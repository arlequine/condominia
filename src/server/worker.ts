// What Cloudflare runs: the API at /v1. The files of the web are served by the platform (wrangler.jsonc, ADR-0022).
import { createApi } from "../api/api.ts";
import { servicesOfRequest } from "./services.ts";

export default createApi(servicesOfRequest);
