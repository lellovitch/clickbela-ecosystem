import { body, ok, route } from "@/lib/api";
import { apiCtx } from "@/lib/auth";
import { createPessoa, type PessoaInput } from "@/lib/pessoas";

export const POST = route(async (req: Request) => {
  const ctx = await apiCtx("porteiro");
  const input = await body<PessoaInput>(req);
  const id = createPessoa(ctx, input);
  return ok({ id });
});
