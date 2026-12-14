(() => {
  const cfg = window.VF_CONFIG || {};
  const clips = window.VF_CLIPS || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const local = location.protocol === "file:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- clips ---------- */
  const folders = { shows: "2-shows", giras: "3-giras", verticales: "4-verticales", otros: "5-otros" };
  const player = $(".player");
  const playerVideo = $("video", player);

  /* ---------- sonido: solo un video suena a la vez ---------- */
  let stopSound = null;
  function silence() {
    if (stopSound) stopSound();
    stopSound = null;
  }
  function soundLabel(btn, on) {
    btn.textContent = on ? "Silenciar" : "Activar sonido";
    btn.setAttribute("aria-pressed", String(on));
  }
  // Si el video que suena sale de la pantalla, se calla.
  const away = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting && e.target.querySelector('[aria-pressed="true"]')) silence();
  }));

  function playInCard(card, clip, btn) {
    const v = Object.assign(document.createElement("video"), { src: clip.video, poster: clip.poster, loop: true, playsInline: true });
    $("img", card).after(v);
    stopSound = () => { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); soundLabel(btn, false); };
    soundLabel(btn, true);
    v.play().catch(silence);
  }

  function open(clip) {
    silence();
    playerVideo.src = clip.video;
    playerVideo.poster = clip.poster;
    $("p", player).textContent = [clip.title, clip.subtitle].filter(Boolean).join(", ");
    player.showModal();
    playerVideo.play().catch(() => {});
  }
  player.addEventListener("close", () => { playerVideo.pause(); playerVideo.removeAttribute("src"); playerVideo.load(); });
  player.addEventListener("click", (e) => { if (e.target === player || e.target.closest("[data-close]")) player.close(); });

  const empty = !Object.values(clips).some((list) => list.length);

  $$("[data-clips]").forEach((box) => {
    const key = box.dataset.clips;
    const list = clips[key] || [];
    if (!list.length) {
      if (local && empty) {
        // Aviso solo para ti en tu computadora. El público no lo ve.
        const slot = document.createElement("p");
        slot.className = "slot";
        slot.innerHTML = `Aquí van tus videos. Suéltalos en <code>clips/originales/${folders[key]}</code> y abre <code>Publicar clips.command</code>.`;
        box.append(slot);
      } else {
        box.closest(`[data-section="${key}"]`)?.setAttribute("hidden", "");
      }
      return;
    }
    list.forEach((clip) => {
      const card = document.createElement("div");
      card.className = clip.vertical ? "clip is-vertical" : "clip";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "clip-open";
      const img = Object.assign(document.createElement("img"), { src: clip.poster, alt: "", loading: "lazy" });
      const label = document.createElement("span");
      label.textContent = clip.title;
      if (clip.subtitle) label.append(Object.assign(document.createElement("small"), { textContent: clip.subtitle }));
      b.setAttribute("aria-label", `Reproducir ${clip.title} ${clip.subtitle || ""}`);
      b.append(img, label);
      b.addEventListener("click", () => open(clip));
      const sound = Object.assign(document.createElement("button"), { type: "button", className: "clip-sound" });
      soundLabel(sound, false);
      sound.addEventListener("click", () => {
        const on = sound.getAttribute("aria-pressed") === "true";
        silence();
        if (!on) playInCard(card, clip, sound);
      });
      card.append(b, sound);
      away.observe(card);
      box.append(card);
    });
  });

  const hero = (clips.portada || [])[0];
  if (hero) {
    const v = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, poster: hero.poster, src: hero.video });
    v.autoplay = !still;
    $("[data-hero]").append(v);
    const sound = Object.assign(document.createElement("button"), { type: "button", className: "clip-sound hero-sound" });
    soundLabel(sound, false);
    sound.addEventListener("click", () => {
      const on = sound.getAttribute("aria-pressed") === "true";
      silence();
      if (on) return;
      v.muted = false;
      v.play().catch(() => {});
      soundLabel(sound, true);
      stopSound = () => { v.muted = true; soundLabel(sound, false); };
    });
    $(".hero").append(sound);
    away.observe($(".hero"));
    if (hero.vertical) $(".hero").classList.add("hero-vertical");
  }
  if (!local && !["shows", "giras", "verticales", "otros"].some((k) => (clips[k] || []).length)) {
    $$('[data-needs-clips], .nav a[href="#videos"]').forEach((a) => a.remove());
  }

  /* ---------- fotos ---------- */
  const viewer = $(".viewer");
  const track = $(".viewer-track");
  const photos = $$(".photo");
  const current = () => Math.round(track.scrollTop / track.clientHeight) || 0;
  const syncSteps = () => {
    const i = current();
    $$("[data-step]", viewer).forEach((b) => (b.disabled = b.dataset.step === "-1" ? i === 0 : i === photos.length - 1));
  };
  const step = (by) => track.scrollBy({
    top: by * track.clientHeight,
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });

  track.append(...photos.map((b) => {
    const img = $("img", b);
    const slide = document.createElement("div");
    slide.className = "viewer-slide";
    slide.append(Object.assign(new Image(), { loading: "lazy", src: img.src, alt: img.alt }));
    return slide;
  }));

  photos.forEach((b, i) => b.addEventListener("click", () => {
    silence();
    viewer.showModal();
    track.scrollTop = i * track.clientHeight;
    syncSteps();
  }));
  track.addEventListener("scroll", syncSteps, { passive: true });
  viewer.addEventListener("keydown", (e) => {
    const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    step(by);
  });
  // con ratón o trackpad, cada gesto de scroll avanza una foto
  let wheelLock = false;
  let wheelTimer;
  track.addEventListener("wheel", (e) => {
    if (e.ctrlKey) return;
    e.preventDefault();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => (wheelLock = false), 200);
    const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (wheelLock || Math.abs(delta) < 4) return;
    wheelLock = true;
    step(Math.sign(delta));
  }, { passive: false });
  // deslizar de lado también cambia de foto
  let from = null;
  track.addEventListener("touchstart", (e) => { from = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  track.addEventListener("touchend", (e) => {
    if (!from) return;
    const dx = e.changedTouches[0].clientX - from.clientX;
    const dy = e.changedTouches[0].clientY - from.clientY;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    from = null;
  }, { passive: true });
  viewer.addEventListener("click", (e) => {
    const by = e.target.closest("[data-step]");
    if (by) step(Number(by.dataset.step));
    else if (e.target.closest("[data-close]") || e.target.classList.contains("viewer-slide")) viewer.close();
  });

  /* ---------- entrada suave ---------- */
  document.documentElement.classList.add("js");
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  $$(".reveal").forEach((el) => io.observe(el));

  /* ---------- contacto ---------- */
  $$("[data-wa]").forEach((a) => (a.href = `https://wa.me/${cfg.whatsapp}`));
  if (cfg.instagram) $$("[data-ig]").forEach((a) => { a.href = cfg.instagram; a.hidden = false; });

  /* ---------- registro ---------- */
  const form = $("#form");
  const dates = $("#dates");
  const done = $("#done");
  let n = 0;

  function addDate() {
    n += 1;
    const row = document.createElement("div");
    row.className = "date-row";
    row.innerHTML = `
      <label class="field">Fecha<input type="date" name="fecha" required><small class="error"></small></label>
      <label class="field">Ciudad<input name="ciudad" required><small class="error"></small></label>
      <label class="field">País<input name="pais" required value="Bolivia"><small class="error"></small></label>
      <label class="field">Lugar del show<input name="lugar" placeholder="Teatro, festival, local"><small class="error"></small></label>
      <button type="button" class="btn btn-ghost btn-small remove">Quitar</button>`;
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    $('[name="fecha"]', row).min = d.toISOString().slice(0, 10);
    $(".remove", row).addEventListener("click", () => { row.remove(); syncRemove(); });
    dates.append(row);
    syncRemove();
  }
  function syncRemove() {
    const rows = $$(".date-row", dates);
    rows.forEach((r) => ($(".remove", r).hidden = rows.length === 1));
  }
  function syncType() {
    const solo = form.tipo.value === "Un show";
    $("#add-date").hidden = solo;
    if (solo) { $$(".date-row", dates).slice(1).forEach((r) => r.remove()); syncRemove(); }
  }
  addDate();
  syncType();
  $("#add-date").addEventListener("click", addDate);
  form.addEventListener("change", (e) => e.target.name === "tipo" && syncType());
  $$("[data-pick]").forEach((b) => b.addEventListener("click", () => {
    done.hidden = true;
    form.hidden = false;
    $(`input[value="${b.dataset.pick}"]`, form).checked = true;
    syncType();
    $("#registro").scrollIntoView();
  }));

  function check(input) {
    let msg = "";
    const v = input.value.trim();
    if (input.required && !v) msg = "Completa este dato.";
    else if (input.name === "whatsapp" && v.replace(/\D/g, "").length < 8) msg = "Escribe el número completo, con código de país.";
    else if (input.type === "email" && v && !input.validity.valid) msg = "Revisa el correo.";
    else if (input.type === "date" && input.validity.rangeUnderflow) msg = "Elige una fecha desde hoy.";
    input.setAttribute("aria-invalid", Boolean(msg));
    const small = input.parentElement.querySelector(".error");
    if (small) small.textContent = msg;
    return !msg;
  }
  form.addEventListener("input", (e) => e.target.getAttribute("aria-invalid") === "true" && check(e.target));

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const bad = $$("input:not([type=radio]):not([type=checkbox])", form).filter((i) => !check(i));
    $(".form-error", form).textContent = bad.length ? "Faltan datos. Revisa los campos marcados." : "";
    if (bad.length) return bad[0].focus();

    const get = (name) => (form.elements[name]?.value || "").trim();
    const servicios = $$('[name="servicio"]:checked', form).map((c) => c.value);
    const fechas = $$(".date-row", dates).map((r) => {
      const val = (name) => $(`[name="${name}"]`, r).value.trim();
      const [y, m, d] = val("fecha").split("-");
      return `- ${d}/${m}/${y}, ${val("ciudad")}, ${val("pais")}${val("lugar") ? ` (${val("lugar")})` : ""}`;
    });
    const text = [
      `Hola Victor, quiero registrar: ${form.tipo.value}`,
      "",
      `Artista o grupo: ${get("artista")}`,
      get("genero") ? `Género: ${get("genero")}` : null,
      `Contacto: ${get("contacto")}`,
      `WhatsApp: ${get("whatsapp")}`,
      get("email") ? `Correo: ${get("email")}` : null,
      get("enlace") ? `Enlace: ${get("enlace")}` : null,
      "",
      "Fechas:",
      ...fechas,
      "",
      `Necesito: ${servicios.join(", ") || "Por definir"}`,
      get("notas") ? `Notas: ${get("notas")}` : null,
    ].filter((line) => line !== null).join("\n");

    $("#summary").textContent = text;
    $("#send-wa").href = `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(text)}`;
    form.hidden = true;
    done.hidden = false;
    done.focus();

    if (cfg.formEndpoint) {
      fetch(cfg.formEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ registro: text }),
      }).catch(() => {}); // WhatsApp sigue siendo el envío principal
    }
  });

  $("#edit").addEventListener("click", () => { done.hidden = true; form.hidden = false; });
  $("#copy").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try { await navigator.clipboard.writeText($("#summary").textContent); btn.textContent = "Copiado"; }
    catch { btn.textContent = "Selecciona el texto y cópialo"; }
    setTimeout(() => (btn.textContent = "Copiar resumen"), 2500);
  });
})();
