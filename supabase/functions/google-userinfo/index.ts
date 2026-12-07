import { googleUserInfoHandler } from './handler.ts'

Deno.serve(request => googleUserInfoHandler(request))
