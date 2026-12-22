import { api } from "../../../web/api.ts";

const handle = (request: Request) => api.fetch(request);

export { handle as DELETE, handle as GET, handle as POST };
