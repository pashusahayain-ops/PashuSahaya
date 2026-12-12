export class PashuSahayaContainer {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    return this.ctx.container.fetch(request, { port: 8080 });
  }
}

export default {
  async fetch(request, env) {
    const id = env.PASHUSAHAYA_CONTAINER.idFromName("pashusahaya-main");
    const stub = env.PASHUSAHAYA_CONTAINER.get(id);
    return stub.fetch(request);
  },
};
