import {
  configureStore,
  createListenerMiddleware,
  isAnyOf,
} from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";

import authReducer, { checkAuth, login } from "./slices/authSlice";
import {
  resetResearchDesk,
  unsealResearchDesk,
} from "../research/researchDeskSession";
import documentReducer from "./slices/documentSlice";
import searchReducer from "./slices/searchSlice";
import uiReducer from "./slices/uiSlice";
import { api } from "./api";

// Cached documents and admin queries must not carry over to a different account.
const session = createListenerMiddleware();
session.startListening({
  matcher: isAnyOf(login.fulfilled, checkAuth.fulfilled),
  effect: (action) => {
    const signingIn = login.fulfilled.match(action);
    const user = signingIn ? action.payload.user : action.payload;
    if (signingIn) resetResearchDesk();
    if (user) unsealResearchDesk(`${user.id}:${user.role}`);
  },
});
session.startListening({
  predicate: (_, current, previous) => {
    const before = (previous as { auth: ReturnType<typeof authReducer> }).auth
      .user;
    const after = (current as { auth: ReturnType<typeof authReducer> }).auth
      .user;
    return !!before && (after?.id !== before.id || after?.role !== before.role);
  },
  effect: (_, { dispatch, getState }) => {
    if (!(getState() as { auth: ReturnType<typeof authReducer> }).auth.user)
      resetResearchDesk();
    dispatch(api.util.resetApiState());
  },
});

export const store = configureStore({
  reducer: {
    auth: authReducer,
    document: documentReducer,
    search: searchReducer,
    ui: uiReducer,
    [api.reducerPath]: api.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ["document/uploadFile/fulfilled"],
      },
    }).concat(api.middleware, session.middleware),
});

setupListeners(store.dispatch);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
