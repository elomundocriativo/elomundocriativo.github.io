(() => {
  const c = window.CARTAO;
  const $ = (id) => document.getElementById(id);
  const fone = c.whatsapp.replace(/\D/g, "");
  const insta = c.instagram.trim().replace(/^@/, "");

  function ligar(id, url, texto) {
    const a = $(id), rotulo = a.querySelector("small");
    if (!url) { rotulo.textContent = "Em breve"; return; }
    a.href = url;
    if (texto) rotulo.textContent = texto;
    if (/^https?:/.test(url)) { a.target = "_blank"; a.rel = "noopener"; }
  }
  ligar("whatsapp", fone && `https://wa.me/${fone}?text=${encodeURIComponent(c.mensagem)}`);
  ligar("instagram", insta && `https://www.instagram.com/${insta}/`, "@" + insta);
  ligar("catalogo", c.catalogo);

  const pagina = location.href.split(/[?#]/)[0];

  $("salvar").hidden = !fone;
  $("salvar").onclick = () => {
    const vcard = [
      "BEGIN:VCARD", "VERSION:3.0", `N:;${c.nome};;;`, `FN:${c.nome}`, `ORG:${c.nome}`,
      `TEL;TYPE=CELL:+${fone}`, `URL:${pagina}`, "END:VCARD", "",
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([vcard], { type: "text/vcard;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "contato.vcf" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  $("compartilhar").onclick = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: c.nome, url: pagina });
      await navigator.clipboard.writeText(pagina);
      $("aviso").textContent = "Link copiado.";
    } catch (e) {
      // AbortError: a pessoa só fechou a janela de compartilhar
      if (e.name !== "AbortError") $("aviso").textContent = "Copie o link: " + pagina;
    }
  };
})();
