// interrupt() finds out what it is pausing through AsyncLocalStorage, which LangGraph only activates by itself in Node. In
// a Worker it gets the version for browsers, and without this every approval fails (ADR-0027).
import { AsyncLocalStorage } from "node:async_hooks";
import { AsyncLocalStorageProviderSingleton } from "@langchain/core/singletons";

AsyncLocalStorageProviderSingleton.initializeGlobalInstance(new AsyncLocalStorage());
