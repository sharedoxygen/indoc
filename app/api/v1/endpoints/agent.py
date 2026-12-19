"""
Autonomous research agent endpoints.

Exposes inDoc's ReAct agent: give it a goal and it will plan, search, read, and
re-plan over the user's accessible documents until it can answer - returning
the answer and activity. Detailed traces are restricted to administrators.
"""

import json
import logging

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user, get_db
from app.models.user import User, UserRole
from app.schemas.agent import AgentRunRequest, AgentRunResponse, AgentStepSchema
from app.services.agent.agent_service import AgentService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/run", response_model=AgentRunResponse)
async def run_agent(
    request: AgentRunRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> AgentRunResponse:
    """
    Run the autonomous research agent toward a goal.

    The agent reasons step by step, choosing tools (list / search / read) over
    the caller's access-controlled documents, and returns a grounded answer
    with a record of completed actions.
    """
    agent = AgentService(db, current_user)
    document_ids = (
        [str(doc_id) for doc_id in request.document_ids]
        if request.document_ids
        else None
    )

    logger.info(
        f"Agent run started by user={current_user.id} goal={request.goal[:80]!r}"
    )
    try:
        result = await agent.run(
            goal=request.goal,
            document_ids=document_ids,
            max_steps=request.max_steps,
        )
    except Exception as exc:
        logger.exception("Research failed")
        raise HTTPException(
            status_code=500, detail="Research could not be completed."
        ) from exc

    include_trace = current_user.role == UserRole.ADMIN
    return AgentRunResponse(
        goal=result.goal,
        final_answer=result.final_answer,
        steps=[
            AgentStepSchema(
                step=s.step,
                thought=s.thought if include_trace else "",
                action=s.action,
                action_input=s.action_input if include_trace else {},
                observation=s.observation if include_trace else "",
            )
            for s in result.steps
        ],
        iterations=result.iterations,
        stopped_reason=result.stopped_reason,
        tools_available=result.tools_available,
    )


@router.post("/stream")
async def stream_agent(
    request: AgentRunRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> StreamingResponse:
    """
    Stream research activity and the final answer as Server-Sent Events.

    Event stream (trace fields only included for administrators):
      {"type": "start",  "goal", "tools_available"}
      {"type": "planning", "step"}
      {"type": "tool_start", "step", "thought", "action", "action_input"}
      {"type": "step",   "step", "thought", "action", "action_input", "observation"}
      {"type": "final",  "final_answer", "iterations", "stopped_reason"}
    """
    agent = AgentService(db, current_user)
    document_ids = (
        [str(doc_id) for doc_id in request.document_ids]
        if request.document_ids
        else None
    )

    async def event_source():
        try:
            async for event in agent.run_stream(
                goal=request.goal,
                document_ids=document_ids,
                max_steps=request.max_steps,
            ):
                if event["type"] == "error":
                    logger.warning("Research failed: %s", event.get("message"))
                    event = {
                        "type": "error",
                        "message": "Research could not be completed.",
                    }
                elif current_user.role != UserRole.ADMIN and event["type"] in {
                    "step",
                    "tool_start",
                }:
                    event = {key: event[key] for key in ("type", "step", "action")}
                yield f"data: {json.dumps(event)}\n\n"
        except Exception:
            logger.exception("Agent stream failed")
            yield f"data: {json.dumps({'type': 'error', 'message': 'Research could not be completed.'})}\n\n"

    return StreamingResponse(
        event_source(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
