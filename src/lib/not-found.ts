const styles = `
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center;
    background: #07080b; color: #f5f2ea;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    background-image: radial-gradient(900px 500px at 80% -10%, rgba(232,180,94,.1), transparent 60%);
  }
  main { width: min(100% - 3rem, 34rem); padding: 3rem 0; }
  .eyebrow { margin: 0 0 .75rem; color: #e8b45e; font-size: .72rem; font-weight: 600; letter-spacing: .2em; text-transform: uppercase; }
  h1 { margin: 0; font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; font-size: clamp(2.2rem, 7vw, 3.4rem); font-weight: 500; line-height: 1.08; letter-spacing: -.02em; }
  p { margin: 1rem 0 0; color: #a29e94; line-height: 1.6; }
  a { display: inline-flex; margin-top: 1.75rem; padding: .8rem 1.3rem; border-radius: 999px; background: #e8b45e; color: #181206; font-size: .9rem; font-weight: 600; text-decoration: none; }
  a:hover { background: #f2c470; }
`;

export function notFoundResponse(message: string): Response {
  const html = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Não encontrado · Mesa Viva</title>
    <style>${styles}</style>
  </head>
  <body>
    <main>
      <p class="eyebrow">404</p>
      <h1>${message}</h1>
      <p>O link pode ter expirado, o prato saiu do cardápio ou o restaurante não está ativo.</p>
      <a href="/">Voltar ao início</a>
    </main>
  </body>
</html>`;

  return new Response(html, {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}
