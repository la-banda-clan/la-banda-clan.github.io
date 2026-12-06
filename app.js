(() => {
  const $ = (selector) => document.querySelector(selector);
  const config = window.LA_BANDA_CONFIG || {};
  const backendReady = Boolean(config.supabaseUrl && config.supabaseAnonKey && window.supabase?.createClient);
  const db = backendReady ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey) : null;
  const toast = $("#toast");
  let toastTimer;
  let user = null;
  let profile = null;
  let authMode = "login";
  let authContext = "members";
  let communityMode = "members";
  let chatChannel = null;
  let isFollowingClan = false;

  function notice(message) {
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
  }

  function info(title, message) {
    $("#dialogTitle").textContent = title;
    $("#dialogText").textContent = message;
    $("#infoDialog").showModal();
  }

  function requireBackend() {
    if (backendReady) return true;
    notice("El acceso, el chat compartido y las subidas se activarán al conectar el servicio de la web.");
    return false;
  }

  function openAuth(mode = "login", context = "members") {
    authContext = context;
    setAuthMode(mode);
    $("#authDialog").showModal();
  }

  async function openMemberArea() {
    if (!user) {
      openAuth();
      notice("Entra o crea una cuenta para abrir tu espacio.");
      return;
    }
    await refreshIdentity();
    fillMemberForms();
    $("#memberDialog").showModal();
    await Promise.all([loadMyContent(), loadMembershipRequest()]);
  }

  function setAuthMode(mode) {
    authMode = mode;
    const signup = mode === "signup";
    $("#authTitle").textContent = signup ? "Crear una cuenta" : authContext === "members" ? "Acceso de miembros" : "Accede a La Banda";
    $("#authSubmit").textContent = signup ? "Crear cuenta" : "Entrar";
    $("#displayNameRow").hidden = !signup;
    $("#authForm [name=password]").autocomplete = signup ? "new-password" : "current-password";
    $("#authSwitchButton").hidden = false;
    $("#authSwitchButton").textContent = signup ? "¿Ya tienes cuenta? Entrar" : "¿No tienes cuenta? Crear cuenta";
    $("#authFeedback").textContent = "";
  }

  document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => $(`#${button.dataset.close}`).close()));
  $("#closeDialog").addEventListener("click", () => $("#infoDialog").close());
  $("#closeLinks").addEventListener("click", () => $("#linksDialog").close());
  ["#authDialog", "#memberDialog", "#communityDialog", "#publicMemberDialog", "#allVideosDialog", "#linksDialog", "#infoDialog"].forEach((selector) => {
    $(selector).addEventListener("click", (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  });
  $("#registerTrigger").addEventListener("click", () => openAuth("signup", "account"));
  $("#membersNavButton").addEventListener("click", openMemberArea);
  $("#authSwitchButton").addEventListener("click", () => setAuthMode(authMode === "signup" ? "login" : "signup"));
  $("#headerProfileButton").addEventListener("click", () => user ? openMemberArea() : openAuth("login", "account"));

  document.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", () => {
    const page = button.dataset.page;
    if (page === "Miembros") return openMemberArea();
    if (page === "Unirse al clan") return openMemberArea();
    if (["Clan", "Miembros destacados", "Usuarios", "Comunidad"].includes(page)) return openCommunity(page === "Usuarios" ? "users" : "members");
    if (page === "Perfil") return user ? openMemberArea() : openAuth();
    if (page === "Vídeos" || page === "Todos los vídeos") return openAllVideos();
    const copy = {
      "Inicio": "Estás en el inicio de La Banda. Aquí se reúnen los directos, los vídeos y la comunidad.",
      "Directos": "Sigue las partidas en vivo de la comunidad La Banda.",
      "Directo en vivo": "LA BANDA | Batalla épica en Battlefield 6.",
      "Nuestro clan": "La Banda: juntos somos más fuertes. Comunidad de Battlefield 6.",
      "Foro": "El foro de la comunidad se abrirá próximamente.",
      "Ranking": "El ranking de jugadores se abrirá próximamente.",
      "Notificaciones": "No hay notificaciones nuevas.",
      "Chat en directo": "Escribe en el chat y reacciona a los mensajes de la comunidad."
    };
    info(page, copy[page] || "Sección de La Banda.");
  }));

  document.querySelectorAll("[data-channel]").forEach((button) => button.addEventListener("click", () => openMemberLinks(button.dataset.channel)));
  $("#socialWhatsApp").addEventListener("click", () => openWhatsApp("Hola, quiero contactar con La Banda."));
  document.querySelectorAll("[data-member]").forEach((button) => button.addEventListener("click", () => openCommunity("members", button.dataset.member)));
  document.querySelector("#searchForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const query = $("#playerSearch").value.trim();
    if (!query) return $("#playerSearch").focus();
    if (!requireBackend()) return;
    const { data, error } = await db.from("profiles").select("display_name,role").ilike("display_name", `%${query}%`).limit(10);
    if (error) return notice(error.message);
    if (!data.length) return info("Sin resultados", `No hay usuarios que coincidan con «${query}».`);
    info("Resultados", data.map((person) => `${person.display_name} · ${person.role === "member" ? "Miembro de La Banda" : "Usuario"}`).join("\n"));
  });

  $("#authForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireBackend()) return;
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    const button = $("#authSubmit");
    button.disabled = true;
    try {
      if (authMode === "signup") {
        const displayName = String(data.get("display_name") || "").trim();
        if (displayName.length < 2) {
          $("#authFeedback").textContent = "Escribe un nombre de al menos 2 caracteres.";
          return;
        }
        const { data: result, error } = await db.auth.signUp({ email, password, options: { data: { display_name: displayName } } });
        if (error) throw error;
        if (result.session) {
          user = result.user;
          $("#authDialog").close();
          await refreshIdentity();
          notice("Cuenta creada. Ya has iniciado sesión.");
        } else {
          setAuthMode("login");
          $("#authForm [name=password]").value = "";
          $("#authFeedback").textContent = "Si el registro se ha aceptado, te enviaremos un correo para confirmar la dirección. Revisa también Spam. Después podrás entrar con tu correo y contraseña.";
        }
      } else {
        const { error } = await db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        $("#authDialog").close();
        notice("Has iniciado sesión.");
      }
    } catch (error) {
      const message = String(error?.message || "");
      const knownErrors = {
        "User already registered": "Ese correo ya tiene una cuenta. Entra o usa «He olvidado mi contraseña».",
        "Database error saving new user": "Supabase no pudo crear el perfil. El administrador debe aplicar la migración de registro incluida en supabase/migrations.",
        "Invalid login credentials": "El correo o la contraseña no coinciden. Si acabas de registrarte, confirma primero tu correo.",
        "Email not confirmed": "Confirma tu correo desde el enlace que te enviamos antes de iniciar sesión."
      };
      $("#authFeedback").textContent = knownErrors[message] || message || "No se pudo completar el acceso. Inténtalo de nuevo.";
    }
    finally { button.disabled = false; }
  });

  async function socialLogin(provider) {
    if (!requireBackend()) return;
    const { error } = await db.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.href.split("#")[0] } });
    if (error) notice(error.message);
  }
  const socialProviders = { google: "Google", facebook: "Facebook" };
  for (const [provider, label] of Object.entries(socialProviders)) {
    const enabled = config.socialProviders?.[provider] === true;
    const button = $(`#${provider}Login`);
    button.disabled = !enabled;
    button.title = enabled ? `Continuar con ${label}` : `${label} estará disponible próximamente`;
  }
  const socialAuthPending = Object.keys(socialProviders).some((provider) => config.socialProviders?.[provider] !== true);
  $("#socialAuthNote").hidden = !socialAuthPending;
  $("#googleLogin").addEventListener("click", () => socialLogin("google"));
  $("#facebookLogin").addEventListener("click", () => socialLogin("facebook"));
  $("#forgotPassword").addEventListener("click", async () => {
    if (!requireBackend()) return;
    const email = $("#authForm [name=email]").value.trim();
    if (!email) return notice("Escribe primero tu correo electrónico.");
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: window.location.href.split("#")[0] });
    notice(error ? error.message : "Te hemos enviado un enlace para cambiar la contraseña.");
  });

  $("#inviteForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireBackend()) return;
    if (!user) return openAuth();
    if (profile?.role === "member") return notice("Tu cuenta ya es miembro de La Banda.");
    const form = event.currentTarget;
    const button = $("#membershipRequestSubmit");
    const message = String(new FormData(form).get("message") || "").trim();
    button.disabled = true;
    try {
      const { error } = await db.from("membership_requests").insert({ user_id: user.id, message: message || null, status: "pending" });
      if (error?.code === "23505") {
        $("#membershipRequestStatus").textContent = "Ya tienes una solicitud pendiente. El clan la revisará.";
        button.disabled = true;
        return;
      }
      if (error) throw error;
      form.reset();
      $("#membershipRequestStatus").textContent = "Solicitud enviada. Seguirás como usuario normal hasta que el clan la apruebe.";
      notice("Solicitud enviada para revisión.");
      await loadMembershipRequest();
    } catch (error) {
      notice(error.message || "No se pudo enviar la solicitud. Inténtalo de nuevo más tarde.");
    } finally {
      if (!$("#membershipRequestStatus").textContent.includes("pendiente")) button.disabled = false;
    }
  });

  $("#profileForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireBackend() || !user) return;
    if (profile?.role !== "member") return notice("El perfil de clan y sus enlaces solo están disponibles para miembros aprobados.");
    const display_name = String(new FormData(event.currentTarget).get("display_name") || "").trim();
    const { error } = await db.from("profiles").update({ display_name }).eq("id", user.id);
    if (error) return notice(error.message);
    notice("Nombre actualizado.");
    await refreshIdentity();
  });

  const providers = { Twitch: "twitch", YouTube: "youtube", TikTok: "tiktok" };
  function validSocialURL(value, provider) {
    if (!value) return null;
    try {
      const url = new URL(value);
      const allowed = { Twitch: ["twitch.tv"], YouTube: ["youtube.com", "youtu.be"], TikTok: ["tiktok.com"] }[provider];
      return url.protocol === "https:" && allowed.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`)) ? url.href : null;
    } catch { return null; }
  }

  $("#linksForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireBackend() || !user) return;
    if (profile?.role !== "member") return notice("El perfil de clan y sus enlaces solo están disponibles para miembros aprobados.");
    const values = new FormData(event.currentTarget);
    for (const [platform, field] of Object.entries(providers)) {
      const value = String(values.get(field) || "").trim();
      if (value && !validSocialURL(value, platform)) return notice(`Comprueba el enlace de ${platform}.`);
      const row = { member_id: user.id, platform, url: value ? validSocialURL(value, platform) : null };
      const result = value
        ? await db.from("member_links").upsert(row, { onConflict: "member_id,platform" })
        : await db.from("member_links").delete().eq("member_id", user.id).eq("platform", platform);
      if (result.error) return notice(result.error.message);
    }
    notice("Enlaces guardados.");
    await loadMyContent();
    await loadCommunity("members");
  });

  $("#videoForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!requireBackend()) return;
    if (!user) {
      notice("Inicia sesión con una cuenta de miembro para publicar vídeos.");
      return openAuth();
    }
    if (profile?.role !== "member") return notice("Solo los miembros aprobados de La Banda pueden publicar vídeos. Solicita acceso y espera la aprobación del clan.");
    const values = new FormData(event.currentTarget);
    const title = String(values.get("title") || "").trim();
    const file = values.get("file");
    const external = String(values.get("video_url") || "").trim();
    if (!file?.size && !external) return notice("Sube un archivo de vídeo o pega un enlace.");
    if (file?.size > 50 * 1024 * 1024) return notice("El vídeo supera 50 MB. Pega un enlace externo o usa un archivo más pequeño.");
    if (file?.size && !["video/mp4", "video/webm"].includes(file.type)) return notice("El archivo debe ser MP4 o WebM.");
    if (external && !/^https:\/\//i.test(external)) return notice("El enlace debe comenzar por https://.");
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    let storagePath = null;
    try {
      if (file?.size) {
        const cleanName = file.name.replace(/[^\p{L}\p{N}._-]/gu, "-").slice(-90);
        storagePath = `${user.id}/${crypto.randomUUID()}-${cleanName}`;
        const { error } = await db.storage.from("video-clips").upload(storagePath, file, { contentType: file.type, upsert: false });
        if (error) throw error;
      }
      const { error } = await db.from("member_videos").insert({ member_id: user.id, title, external_url: external || null, storage_path: storagePath });
      if (error) {
        if (storagePath) await db.storage.from("video-clips").remove([storagePath]);
        throw error;
      }
      event.currentTarget.reset();
      notice("Vídeo publicado en tu perfil de miembro.");
      await Promise.all([loadMyContent(), loadVideos(), loadStats()]);
    } catch (error) { notice(error.message || "No se pudo publicar el vídeo."); }
    finally { button.disabled = false; }
  });

  function fillMemberForms() {
    const isMember = profile?.role === "member";
    const accountName = user ? (profile?.display_name || user.email?.split("@")[0] || "Usuario") : "Crear cuenta";
    $("#headerProfileName").textContent = accountName;
    $("#headerAvatarInitial").textContent = user ? accountName.slice(0, 1).toLocaleUpperCase("es") : "↗";
    $("#notificationButton").hidden = !user;
    $("#headerProfileButton").setAttribute("aria-label", user ? `Perfil de ${accountName}` : "Crear cuenta");
    $("#memberStatus").textContent = !user ? "Inicia sesión con tu cuenta para continuar." : isMember ? `Sesión: ${profile.display_name} · Miembro de La Banda` : `Sesión: ${profile?.display_name || user.email} · Usuario registrado. Puedes participar en la comunidad; la membresía requiere aprobación del clan.`;
    ["#profileForm", "#linksForm", "#videoForm", "#myContent", "#inviteForm"].forEach((selector) => { $(selector).hidden = selector === "#inviteForm" ? isMember : !isMember; });
    if (profile?.display_name) $("#profileForm [name=display_name]").value = profile.display_name;
  }

  async function loadMembershipRequest() {
    const status = $("#membershipRequestStatus");
    const button = $("#membershipRequestSubmit");
    if (!status || !button || !db || !user || profile?.role === "member") return;
    const { data, error } = await db.from("membership_requests")
      .select("status,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      status.textContent = "No se pudo consultar la solicitud. Prueba de nuevo más tarde.";
      button.disabled = false;
      return;
    }
    if (data?.status === "pending") {
      status.textContent = "Solicitud pendiente de revisión. Tu cuenta seguirá siendo de usuario mientras tanto.";
      button.disabled = true;
    } else if (data?.status === "rejected") {
      status.textContent = "La solicitud anterior no fue aprobada. Si quieres, puedes enviar otra.";
      button.disabled = false;
    } else {
      status.textContent = "Las cuentas normales pueden participar en la comunidad. Las solicitudes de miembro las revisa el clan.";
      button.disabled = false;
    }
  }
  $("#notificationButton").addEventListener("click", () => info("Notificaciones", "Aún no tienes notificaciones nuevas."));

  async function loadMyContent() {
    const list = $("#myContent");
    list.replaceChildren();
    if (!db || !user || profile?.role !== "member") return;
    const [{ data: videos, error: videoError }, { data: links, error: linkError }] = await Promise.all([
      db.from("member_videos").select("id,title,external_url,storage_path,created_at").eq("member_id", user.id).order("created_at", { ascending: false }),
      db.from("member_links").select("platform,url").eq("member_id", user.id).order("platform")
    ]);
    if (videoError || linkError) return notice((videoError || linkError).message);
    [...(videos || []).map((item) => ({ kind: "Vídeo", label: item.title, id: item.id, row: item })), ...(links || []).map((item) => ({ kind: item.platform, label: item.url, platform: item.platform }))].forEach((item) => {
      const row = document.createElement("div"); row.className = "content-item";
      const details = document.createElement("span"); details.textContent = item.label;
      const kind = document.createElement("small"); kind.textContent = item.kind; details.prepend(kind);
      row.append(details);
      if (item.kind === "Vídeo") {
        const del = document.createElement("button"); del.type = "button"; del.textContent = "Eliminar";
        del.addEventListener("click", () => deleteVideo(item.row)); row.append(del);
      }
      list.append(row);
    });
    if (!list.childElementCount) list.textContent = "Todavía no has publicado vídeos ni enlaces.";
  }

  async function deleteVideo(item) {
    if (!db || !user) return;
    if (item.storage_path) await db.storage.from("video-clips").remove([item.storage_path]);
    const { error } = await db.from("member_videos").delete().eq("id", item.id);
    if (error) return notice(error.message);
    notice("Vídeo eliminado.");
    await Promise.all([loadMyContent(), loadVideos(), loadStats()]);
  }

  async function loadVideos() {
    const grid = $("#videoGrid");
    grid.replaceChildren();
    if (!db) { for (let i = 0; i < 3; i++) { const slot = document.createElement("div"); slot.className = "video-placeholder"; grid.append(slot); } return; }
    const { data, error } = await db.from("member_videos").select("id,title,external_url,storage_path,member_id,created_at,profiles(display_name)").order("created_at", { ascending: false }).limit(3);
    if (error) { notice(error.message); return; }
    for (let i = 0; i < 3; i++) {
      const slot = document.createElement("div"); slot.className = "video-placeholder";
      const item = data?.[i];
      if (item) {
        if (item.storage_path) {
          const { data: urlData } = db.storage.from("video-clips").getPublicUrl(item.storage_path);
          const video = document.createElement("video"); video.src = urlData.publicUrl; video.controls = true; video.preload = "metadata"; video.title = `${item.title} · ${item.profiles?.display_name || "Miembro"}`; slot.append(video);
        } else if (item.external_url) {
          const link = document.createElement("a"); link.href = item.external_url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "▶"; link.title = `${item.title} · ${item.profiles?.display_name || "Miembro"}`; slot.append(link);
        }
        const caption = document.createElement("span"); caption.className = "video-caption"; caption.textContent = `${item.title} · ${item.profiles?.display_name || "Miembro"}`; slot.append(caption);
      }
      grid.append(slot);
    }
  }

  function formatStat(value) {
    const count = Number(value);
    if (!Number.isFinite(count)) return "—";
    if (count >= 10000) return `${(count / 1000).toFixed(count >= 100000 ? 0 : 1)}K`;
    return count.toLocaleString("es-ES");
  }

  async function loadStats() {
    const memberStat = $("#membersStat");
    const videoStat = $("#videosStat");
    const followerStat = $("#followersStat");
    if (!db) {
      memberStat.textContent = "—";
      videoStat.textContent = "—";
      followerStat.textContent = "—";
      return;
    }
    const [members, videos, followers] = await Promise.all([
      db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "member"),
      db.from("member_videos").select("id", { count: "exact", head: true }),
      db.from("clan_followers").select("user_id", { count: "exact", head: true })
    ]);
    memberStat.textContent = members.error ? "—" : formatStat(members.count);
    videoStat.textContent = videos.error ? "—" : formatStat(videos.count);
    followerStat.textContent = followers.error ? "—" : formatStat(followers.count);
  }

  function updateFollowButton() {
    const button = $("#followClanButton");
    button.setAttribute("aria-pressed", String(isFollowingClan));
    button.setAttribute("aria-label", isFollowingClan ? "Dejar de seguir a La Banda" : "Seguir a La Banda");
    button.title = isFollowingClan ? "Dejar de seguir a La Banda" : "Seguir a La Banda";
  }

  async function loadFollowStatus() {
    if (!db || !user) {
      isFollowingClan = false;
      updateFollowButton();
      return;
    }
    const { data, error } = await db.from("clan_followers").select("user_id").eq("user_id", user.id).maybeSingle();
    if (error) return;
    isFollowingClan = Boolean(data);
    updateFollowButton();
  }

  async function toggleClanFollow() {
    if (!requireBackend()) return;
    if (!user) {
      openAuth();
      return notice("Inicia sesión para seguir a La Banda.");
    }
    const result = isFollowingClan
      ? await db.from("clan_followers").delete().eq("user_id", user.id)
      : await db.from("clan_followers").insert({ user_id: user.id });
    if (result.error) return notice(result.error.message);
    await Promise.all([loadFollowStatus(), loadStats()]);
    notice(isFollowingClan ? "Ahora sigues a La Banda." : "Has dejado de seguir a La Banda.");
  }
  $("#followClanButton").addEventListener("click", toggleClanFollow);

  async function openMemberLinks(platform) {
    if (!requireBackend()) return;
    const { data, error } = await db.from("member_links").select("url,member_id,profiles(display_name)").eq("platform", platform).not("url", "is", null).order("created_at", { ascending: false });
    if (error) return notice(error.message);
    const valid = (data || []).filter((row) => validSocialURL(row.url, platform));
    if (!valid.length) return info(platform, `Todavía no hay miembros con enlace de ${platform}.`);
    if (valid.length === 1) return window.open(valid[0].url, "_blank", "noopener,noreferrer");
    $("#linksTitle").textContent = `Canales de ${platform}`;
    const list = $("#linksList"); list.replaceChildren();
    valid.forEach((row) => {
      const link = document.createElement("a"); link.href = row.url; link.target = "_blank"; link.rel = "noopener noreferrer";
      link.textContent = row.profiles?.display_name || "Miembro"; link.style.cssText = "display:block;padding:10px 0;color:#71c5ff"; list.append(link);
    });
    $("#linksDialog").showModal();
  }

  function openWhatsApp(message) {
    const number = String(config.whatsappNumber || "").replace(/\D/g, "");
    if (!/^[1-9]\d{6,14}$/.test(number)) return notice("El contacto de WhatsApp todavía no está configurado.");
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }

  async function openAllVideos() {
    const list = $("#allVideosList");
    list.replaceChildren();
    if (!db) {
      list.textContent = "Los vídeos se mostrarán aquí cuando se conecte el servicio de la web.";
      $("#allVideosDialog").showModal();
      return;
    }
    const { data, error } = await db.from("member_videos")
      .select("title,external_url,storage_path,created_at,profiles(display_name)")
      .order("created_at", { ascending: false }).limit(1000);
    if (error) return notice(error.message);
    (data || []).forEach((item) => {
      const card = document.createElement("article"); card.className = "video-dialog-card";
      const title = document.createElement("strong"); title.textContent = item.title || "Vídeo de La Banda";
      const author = document.createElement("small"); author.textContent = item.profiles?.display_name || "Miembro de La Banda";
      card.append(title, author);
      if (item.storage_path) {
        const { data: urlData } = db.storage.from("video-clips").getPublicUrl(item.storage_path);
        const video = document.createElement("video"); video.src = urlData.publicUrl; video.controls = true; video.preload = "metadata"; video.title = item.title || "Vídeo de La Banda"; card.append(video);
      } else if (item.external_url) {
        const link = document.createElement("a"); link.href = item.external_url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "▶ Abrir vídeo"; card.append(link);
      }
      list.append(card);
    });
    if (!list.childElementCount) list.textContent = "Todavía no hay vídeos publicados.";
    $("#allVideosDialog").showModal();
  }

  let supportLastMessage = "";
  function addSupportMessage(message, sender = "bot") {
    const bubble = document.createElement("div"); bubble.className = `support-message${sender === "user" ? " user" : ""}`; bubble.textContent = message;
    const messages = $("#supportMessages"); messages.append(bubble); messages.scrollTop = messages.scrollHeight;
  }
  function supportAnswer(message) {
    const text = message.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (/video|subir|publicar|archivo/.test(text)) return "Solo los miembros activos pueden publicar vídeos. Inicia sesión con tu cuenta de miembro, abre «Mi espacio de miembro» y usa el formulario de vídeo. Los archivos admitidos son MP4 o WebM de hasta 50 MB.";
    if (/miembro|clan|invitacion|clave/.test(text)) return "Crea una cuenta normal, inicia sesión y abre «Unirse al clan» para enviar una solicitud. El clan la revisa; solo los miembros aprobados pueden subir vídeos.";
    if (/contrasena|password|correo|entrar|registro|registr/.test(text)) return "Comprueba que has confirmado tu correo y que la contraseña tenga al menos 8 caracteres. Si no recuerdas la contraseña, pulsa «He olvidado mi contraseña» en la ventana de acceso.";
    if (/chat|mensaje|foro|ranking/.test(text)) return "El chat de la página requiere una cuenta. El foro y el ranking aún no están disponibles.";
    return "No encuentro una solución automática para eso. Si aún necesitas ayuda, pulsa «Escribir por WhatsApp» y prepara un mensaje con el problema.";
  }
  $("#supportToggle").addEventListener("click", () => {
    const panel = $("#supportPanel"); panel.hidden = !panel.hidden;
    $("#supportToggle").setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) $("#supportForm [name=message]").focus();
  });
  $("#supportClose").addEventListener("click", () => { $("#supportPanel").hidden = true; $("#supportToggle").setAttribute("aria-expanded", "false"); });
  $("#supportForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const field = event.currentTarget.elements.message;
    supportLastMessage = String(field.value || "").trim();
    if (!supportLastMessage) return;
    addSupportMessage(supportLastMessage, "user");
    addSupportMessage(supportAnswer(supportLastMessage));
    field.value = "";
  });
  $("#supportWhatsapp").addEventListener("click", () => openWhatsApp(`Hola, necesito ayuda con la web de La Banda.${supportLastMessage ? ` Mi problema: ${supportLastMessage}` : ""}`));

  async function openCommunity(mode = "members", selectedName = null) {
    if (!requireBackend()) return;
    communityMode = mode;
    document.querySelectorAll("[data-community]").forEach((button) => button.setAttribute("aria-selected", String(button.dataset.community === mode)));
    const { data, error } = await db.from("profiles").select("id,display_name,role").eq("role", mode === "members" ? "member" : "user").order("display_name");
    if (error) return notice(error.message);
    const list = $("#communityList"); list.replaceChildren();
    const people = selectedName ? (data || []).filter((person) => person.display_name.toLocaleLowerCase("es").includes(selectedName.toLocaleLowerCase("es"))) : data || [];
    people.forEach((person) => {
      const row = document.createElement("div"); row.className = "community-person";
      const avatar = document.createElement("b"); avatar.textContent = (person.display_name || "?").slice(0, 1).toLocaleUpperCase("es");
      const name = document.createElement("span"); name.textContent = person.display_name;
      row.append(avatar, name);
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.addEventListener("click", () => openPublicMember(person));
      row.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") openPublicMember(person); });
      list.append(row);
    });
    if (!people.length) list.textContent = mode === "members" ? "Todavía no hay miembros confirmados." : "Todavía no hay usuarios registrados.";
    $("#communityDialog").showModal();
  }
  document.querySelectorAll("[data-community]").forEach((button) => button.addEventListener("click", () => openCommunity(button.dataset.community)));

  async function openPublicMember(person) {
    if (!db) return;
    $("#publicMemberName").textContent = person.display_name;
    const videoList = $("#publicMemberVideos");
    const linkList = $("#publicMemberLinks");
    videoList.replaceChildren(); linkList.replaceChildren();
    const [{ data: videos, error: videoError }, { data: links, error: linkError }] = await Promise.all([
      db.from("member_videos").select("title,external_url,storage_path,created_at").eq("member_id", person.id).order("created_at", { ascending: false }),
      db.from("member_links").select("platform,url").eq("member_id", person.id).order("platform")
    ]);
    if (videoError || linkError) return notice((videoError || linkError).message);
    (videos || []).forEach((item) => {
      const card = document.createElement("div"); card.className = "content-item";
      const title = document.createElement("span"); title.textContent = item.title; card.append(title);
      if (item.storage_path) {
        const { data } = db.storage.from("video-clips").getPublicUrl(item.storage_path);
        const video = document.createElement("video"); video.src = data.publicUrl; video.controls = true; video.preload = "metadata"; card.append(video);
      } else if (item.external_url) {
        const link = document.createElement("a"); link.href = item.external_url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = "▶ Abrir vídeo"; card.append(link);
      }
      videoList.append(card);
    });
    if (!videoList.childElementCount) videoList.textContent = "Este miembro todavía no ha publicado vídeos.";
    (links || []).forEach((item) => {
      const row = document.createElement("div"); row.className = "content-item";
      const link = document.createElement("a"); link.href = item.url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = `${item.platform}: ${item.url}`;
      row.append(link); linkList.append(row);
    });
    if (!linkList.childElementCount) linkList.textContent = "Este miembro todavía no ha añadido enlaces.";
    $("#publicMemberDialog").showModal();
  }

  async function refreshIdentity() {
    if (!db || !user) { profile = null; fillMemberForms(); await loadFollowStatus(); return; }
    const { data } = await db.from("profiles").select("id,display_name,role").eq("id", user.id).maybeSingle();
    profile = data || null;
    fillMemberForms();
    await Promise.all([loadCommunity("members"), loadStats(), loadFollowStatus()]);
  }

  async function loadCommunity(mode = "members") {
    if (!db) { $("#memberSurface").replaceChildren(Object.assign(document.createElement("span"), { className: "member-empty", textContent: "Aún no hay miembros registrados" })); return; }
    const { data, error } = await db.from("profiles").select("id,display_name,role").eq("role", mode === "members" ? "member" : "user").order("display_name");
    if (error) return;
    if (mode === "members") renderMembers(data || []);
  }

  function renderMembers(members) {
    const surface = $("#memberSurface"); surface.replaceChildren();
    if (!members.length) {
      const empty = document.createElement("span"); empty.className = "member-empty"; empty.textContent = "Aún no hay miembros registrados"; surface.append(empty); return;
    }
    members.slice(0, 5).forEach((member) => {
      const chip = document.createElement("button"); chip.type = "button"; chip.className = "member-chip";
      const avatar = document.createElement("b"); avatar.textContent = (member.display_name || "?").slice(0, 1).toLocaleUpperCase("es");
      chip.append(avatar, document.createTextNode(member.display_name));
      chip.addEventListener("click", () => openPublicMember(member)); surface.append(chip);
    });
  }

  const emojiPicker = $("#emojiPicker");
  $("#emojiButton").addEventListener("click", () => emojiPicker.classList.toggle("open"));
  emojiPicker.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => {
    const input = $("#chatMessage"); input.value += ` ${button.textContent}`; input.focus(); emojiPicker.classList.remove("open");
  }));

  async function loadChat() {
    if (!db) { $("#chatMessages").replaceChildren(); return; }
    const { data: messages, error } = await db.from("chat_messages").select("id,user_id,body,created_at").order("created_at", { ascending: false }).limit(8);
    if (error) return;
    const ids = [...new Set((messages || []).map((message) => message.user_id))];
    const [{ data: profiles }, { data: reactions }] = await Promise.all([
      ids.length ? db.from("profiles").select("id,display_name").in("id", ids) : Promise.resolve({ data: [] }),
      messages?.length ? db.from("chat_reactions").select("message_id,user_id,emoji").in("message_id", messages.map((message) => message.id)) : Promise.resolve({ data: [] })
    ]);
    const names = new Map((profiles || []).map((item) => [item.id, item.display_name]));
    const byMessage = new Map();
    (reactions || []).forEach((reaction) => byMessage.set(reaction.message_id, [...(byMessage.get(reaction.message_id) || []), reaction]));
    const list = $("#chatMessages"); list.replaceChildren();
    [...(messages || [])].reverse().forEach((message) => {
      const row = document.createElement("div"); row.className = "chat-row";
      const author = document.createElement("strong"); author.textContent = `${names.get(message.user_id) || "Jugador"}:`;
      row.append(author, document.createTextNode(message.body));
      const controls = document.createElement("span"); controls.className = "reactions";
      ["👍", "❤️", "😂"].forEach((emoji) => {
        const matching = (byMessage.get(message.id) || []).filter((reaction) => reaction.emoji === emoji);
        const button = document.createElement("button"); button.type = "button"; button.textContent = `${emoji} ${matching.length || ""}`;
        button.setAttribute("aria-label", `Reaccionar con ${emoji}`);
        button.addEventListener("click", () => toggleReaction(message.id, emoji, matching.some((reaction) => reaction.user_id === user?.id)));
        controls.append(button);
      });
      row.append(controls); list.append(row);
    });
    list.scrollTop = list.scrollHeight;
  }

  async function toggleReaction(messageId, emoji, alreadyReacted) {
    if (!user) { openAuth(); return notice("Inicia sesión para reaccionar."); }
    const result = alreadyReacted
      ? await db.from("chat_reactions").delete().eq("message_id", messageId).eq("user_id", user.id).eq("emoji", emoji)
      : await db.from("chat_reactions").insert({ message_id: messageId, user_id: user.id, emoji });
    if (result.error) notice(result.error.message); else await loadChat();
  }

  $("#chatForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = $("#chatMessage");
    const body = input.value.trim();
    if (!body) return input.focus();
    if (!requireBackend()) return;
    if (!user) { openAuth(); return notice("Inicia sesión para escribir en el chat."); }
    const { error } = await db.from("chat_messages").insert({ user_id: user.id, body });
    if (error) return notice(error.message);
    input.value = ""; emojiPicker.classList.remove("open"); await loadChat();
  });

  $("#signOutButton").addEventListener("click", async () => {
    if (!db) return;
    const { error } = await db.auth.signOut();
    if (error) return notice(error.message);
    $("#memberDialog").close(); notice("Sesión cerrada.");
  });

  async function init() {
    setAuthMode("login");
    await Promise.all([loadVideos(), loadStats()]);
    if (!backendReady) {
      renderMembers([]);
      $("#chatMessages").replaceChildren();
      fillMemberForms();
      return;
    }
    const { data: sessionData } = await db.auth.getSession();
    user = sessionData.session?.user || null;
    await refreshIdentity();
    await Promise.all([loadCommunity("members"), loadChat(), loadStats()]);
    chatChannel = db.channel("la-banda-live-chat")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, loadChat)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_reactions" }, loadChat)
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => { loadCommunity("members"); loadStats(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "member_videos" }, () => { loadVideos(); loadStats(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "clan_followers" }, () => { loadStats(); loadFollowStatus(); })
      .subscribe();
    db.auth.onAuthStateChange((_event, session) => {
      user = session?.user || null;
      setTimeout(async () => {
        await refreshIdentity();
        await Promise.all([loadChat(), loadVideos(), loadStats()]);
      }, 0);
    });
  }

    init().catch((error) => {
      console.error("La Banda initialization failed", error);
      notice("No se pudieron cargar los servicios. Recarga la página y vuelve a intentarlo.");
    });
})();
