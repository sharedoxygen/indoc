"""
Document schemas
"""

import uuid
from datetime import datetime
from typing import List, Optional, Union

from pydantic import BaseModel, ConfigDict, Field


class DocumentBase(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    tags: List[str] = Field(default_factory=list)


class DocumentCreate(DocumentBase):
    pass


class DocumentUpdate(DocumentBase):
    pass


class DocumentResponse(DocumentBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    uuid: Union[str, uuid.UUID]
    filename: str
    file_type: str
    file_size: int
    status: str
    virus_scan_status: str
    can_edit: bool = False
    full_text: str | None = None
    created_at: datetime
    updated_at: datetime


class DocumentList(BaseModel):
    total: int
    documents: List[DocumentResponse]
