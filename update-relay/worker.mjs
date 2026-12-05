import { DurableObject } from 'cloudflare:workers';
import { createPatchRelay } from './relay.mjs';

export class PatchUpdates extends DurableObject {
 constructor(ctx,env) {
  super(ctx,env);
  this.relay=createPatchRelay({store:ctx.storage.kv,token:env.PATCH_RELAY_TOKEN});
 }
 fetch(request) {return this.relay.fetch(request);}
}
export default {
 fetch(request,env) {
  const route=new URL(request.url).pathname;
  if(route!=='/events'&&route!=='/publish')return new Response('Not found.',{status:404});
  const stub=env.PATCH_UPDATES.get(env.PATCH_UPDATES.idFromName('browser-preview'));
  return stub.fetch(request);
 },
};
