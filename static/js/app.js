(function () {
  const USER_KEY_STORAGE = "pollinations_user_key";
  const LAST_RESULT_STORAGE = "creatorpack_last_result";
  const HISTORY_STORAGE = "creatorpack_history";
  const LANGUAGE_STORAGE = "creatorpack_lang";
  const COOKIE_STORAGE = "creatorpack_cookie_choice";
  const GENERATE_MAX_RETRIES = 3;
  const GENERATE_ATTEMPT_LIMIT = GENERATE_MAX_RETRIES + 1;
  const I18N = window.CREATORPACK_I18N || {};
  let lastPollenStatus = null;

  const qs = (selector, root = document) => root.querySelector(selector);
  const qsa = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function t(path, fallback) {
    const value = path.split(".").reduce((node, key) => (node && node[key] !== undefined ? node[key] : undefined), I18N);
    return value === undefined ? fallback : value;
  }

  function routeUrl(name, fallback) {
    return window[name] || fallback;
  }

  function getUserKey() {
    return localStorage.getItem(USER_KEY_STORAGE) || "";
  }

  function formatPollen(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return "0";
    if (number >= 10) return number.toFixed(1).replace(/\.0$/, "");
    if (number >= 1) return number.toFixed(2).replace(/0$/, "").replace(/\.$/, "");
    return number.toFixed(4).replace(/0+$/, "").replace(/\.$/, "") || "0";
  }

  function interpolate(template, values) {
    return String(template || "").replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
  }

  function sleep(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function showToast(message, type = "info") {
    const toast = qs("[data-toast]");
    if (!toast) return;
    toast.textContent = message;
    toast.dataset.type = type;
    toast.classList.add("is-visible");
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove("is-visible"), 3600);
  }

  function readHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HISTORY_STORAGE) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function writeHistory(items) {
    localStorage.setItem(HISTORY_STORAGE, JSON.stringify(items.slice(0, 10)));
  }

  function jobTitle(payload = {}) {
    return [payload.niche, payload.platform].filter(Boolean).join(" - ") || t("user_menu.untitled_job", "Content pack");
  }

  function formatHistoryDate(value) {
    if (!value) return t("user_menu.never", "Not yet");
    try {
      return new Intl.DateTimeFormat(window.CURRENT_LANG || undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value));
    } catch (error) {
      return value;
    }
  }

  function saveGeneratedJob(pack, payload) {
    const id = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const item = {
      id,
      title: jobTitle(payload),
      created_at: new Date().toISOString(),
      niche: payload.niche || "",
      platform: payload.platform || "",
      language: payload.language || "",
      ideas_count: payload.ideas_count || "",
      pack,
    };
    writeHistory([item, ...readHistory()]);
    renderUserMenu();
    return item;
  }

  function closeUserMenu() {
    const button = qs("[data-user-menu-button]");
    const panel = qs("[data-user-menu-panel]");
    if (button) button.setAttribute("aria-expanded", "false");
    if (panel) panel.hidden = true;
  }

  function renderUserMenu() {
    const menu = qs("[data-user-menu]");
    if (!menu) return;

    const isConnected = Boolean(getUserKey());
    const button = qs("[data-user-menu-button]", menu);
    const panel = qs("[data-user-menu-panel]", menu);
    menu.hidden = !isConnected;

    if (!isConnected) {
      closeUserMenu();
      return;
    }

    const history = readHistory();
    const latest = history[0];
    const status = lastPollenStatus || latest?.pack?.pollen_status || {};
    const balanceValue = status.balance_after ?? status.balance;
    const pollenText = Number.isFinite(Number(balanceValue)) ? `${formatPollen(balanceValue)} Pollen` : "--";

    const connection = qs("[data-user-menu-connection]", menu);
    const jobs = qs("[data-user-menu-jobs]", menu);
    const last = qs("[data-user-menu-last]", menu);
    const pollen = qs("[data-user-menu-pollen]", menu);
    const list = qs("[data-user-history-list]", menu);

    if (connection) connection.textContent = t("status.connected", "Pollinations connected");
    if (jobs) jobs.textContent = String(history.length);
    if (last) last.textContent = latest ? formatHistoryDate(latest.created_at) : t("user_menu.never", "Not yet");
    if (pollen) pollen.textContent = pollenText;

    if (list) {
      list.innerHTML = history.length
        ? history.slice(0, 6).map((item) => {
            const subtitle = [item.platform, item.language, formatHistoryDate(item.created_at)].filter(Boolean).join(" | ");
            return `
              <button class="history-item" type="button" data-history-item="${escapeHtml(item.id)}">
                <span>
                  <strong>${escapeHtml(item.title || t("user_menu.untitled_job", "Content pack"))}</strong>
                  <small>${escapeHtml(subtitle)}</small>
                </span>
                <span>${escapeHtml(t("user_menu.open_job", "Open"))}</span>
              </button>
            `;
          }).join("")
        : `<p class="history-empty">${escapeHtml(t("user_menu.empty_history", "No saved jobs yet."))}</p>`;
    }

    if (button && panel?.hidden === false) {
      button.setAttribute("aria-expanded", "true");
    }
  }

  function setPollenCardLoading() {
    const card = qs("[data-pollen-card]");
    if (!card) return;
    card.hidden = false;
    card.dataset.status = "checking";
    const balance = qs("[data-pollen-balance]", card);
    const message = qs("[data-pollen-message]", card);
    const model = qs("[data-pollen-model]", card);
    if (balance) balance.textContent = t("status.checking", "Checking connection");
    if (message) message.textContent = t("dashboard.pollen_checking", "Checking how much Pollen is available.");
    if (model) model.textContent = "";
  }

  function updatePollenCard(status) {
    const card = qs("[data-pollen-card]");
    if (!card) return;
    if (!status) {
      card.hidden = true;
      return;
    }

    const balance = Number(status.balance);
    const hasBalance = Number.isFinite(balance);
    const imageModel = status.image_model || {};
    const capabilities = status.capabilities || {};
    const maxImages = capabilities.max_basic_images;
    const severity = status.severity || capabilities.severity || "unknown";
    const balanceText = hasBalance ? formatPollen(balance) : "--";
    const modelName = imageModel.name || "flux";
    const countText = maxImages === null || maxImages === undefined ? "--" : String(maxImages);

    const balanceNode = qs("[data-pollen-balance]", card);
    const messageNode = qs("[data-pollen-message]", card);
    const modelNode = qs("[data-pollen-model]", card);

    card.hidden = false;
    card.dataset.status = severity;
    if (balanceNode) balanceNode.textContent = hasBalance ? `${balanceText} Pollen` : "--";

    let messageKey = "dashboard.pollen_unknown";
    let fallback = "Could not read your Pollen balance yet.";
    if (severity === "ok") {
      messageKey = "dashboard.pollen_ready";
      fallback = "You have {balance} Pollen. With {model}, you can create about {count} basic image previews.";
    } else if (severity === "low") {
      messageKey = "dashboard.pollen_low";
      fallback = "Low Pollen: {balance} available. With {model}, you can create about {count} basic image previews.";
    } else if (severity === "empty") {
      messageKey = "dashboard.pollen_empty";
      fallback = "No Pollen available for image previews. Add Pollen or generate text-only prompts.";
    }

    if (messageNode) {
      messageNode.textContent = interpolate(t(messageKey, fallback), {
        balance: balanceText,
        model: modelName,
        count: countText,
      });
    }

    if (modelNode) {
      const size = imageModel.size ? ` | ${imageModel.size}` : "";
      modelNode.textContent = `${t("dashboard.pollen_model", "Basic image model")}: ${modelName}${size}`;
    }
  }

  async function refreshPollenStatus() {
    const key = getUserKey();

    if (!key) {
      lastPollenStatus = null;
      updatePollenCard(null);
      renderUserMenu();
      return;
    }

    setPollenCardLoading();
    try {
      const response = await fetch(window.API_POLLINATIONS_STATUS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_key: key }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || t("toast.pollen_status_failed", "Could not read your Pollen balance."));
      lastPollenStatus = data.pollen_status;
      updatePollenCard(lastPollenStatus);
      renderUserMenu();
    } catch (error) {
      lastPollenStatus = { severity: "unknown", image_model: { name: "flux" }, capabilities: {} };
      updatePollenCard(lastPollenStatus);
      renderUserMenu();
      showToast(error.message, "error");
    }
  }

  function updateConnectLinks(isConnected) {
    const connectLabel = t("buttons.connect", "Connect Pollinations");
    const disconnectLabel = t("buttons.disconnect", "Disconnect Pollinations");
    qsa("[data-connect-link]").forEach((link) => {
      link.textContent = isConnected ? disconnectLabel : connectLabel;
      link.href = isConnected ? "#disconnect" : routeUrl("CONNECT_URL", "/connect");
      link.dataset.disconnect = isConnected ? "true" : "false";
      link.classList.toggle("button-danger", isConnected);
      link.setAttribute("aria-label", isConnected ? disconnectLabel : connectLabel);
    });
  }

  function updateConnectionUi() {
    const key = getUserKey();
    const isConnected = Boolean(key);
    const indicator = qs("[data-key-indicator]");
    const pill = qs("[data-connection-pill]");
    const connectRequired = qs("[data-connect-required]");
    const authenticatedPanel = qs("[data-authenticated-panel]");

    if (indicator) {
      indicator.classList.toggle("is-connected", isConnected);
      indicator.title = isConnected
        ? t("status.connected", "Pollinations connected")
        : t("status.not_connected", "Pollinations not connected");
      indicator.setAttribute("aria-label", indicator.title);
    }

    if (pill) {
      pill.classList.toggle("is-connected", isConnected);
      qs("strong", pill).textContent = isConnected
        ? t("status.connected", "Pollinations connected")
        : t("status.connect", "Connect Pollinations");
    }

    if (connectRequired) {
      connectRequired.hidden = isConnected;
    }

    if (authenticatedPanel) {
      authenticatedPanel.hidden = !isConnected;
    }

    if (!isConnected) {
      lastPollenStatus = null;
      updatePollenCard(null);
    }

    updateConnectLinks(isConnected);
    renderUserMenu();
  }

  function apiKeyFromParams(params) {
    return (
      params.get("api_key") ||
      params.get("key") ||
      params.get("access_token") ||
      params.get("token") ||
      ""
    );
  }

  function extractApiKeyFromCallback() {
    const rawHash = window.location.hash.replace(/^#/, "");
    const hashParams = new URLSearchParams(rawHash);
    const queryParams = new URLSearchParams(window.location.search);
    const paramKey = apiKeyFromParams(hashParams) || apiKeyFromParams(queryParams);

    if (paramKey) {
      return paramKey.trim();
    }

    if (rawHash && !rawHash.includes("=")) {
      return decodeURIComponent(rawHash).trim();
    }

    const decodedHash = decodeURIComponent(rawHash);
    const keyMatch = decodedHash.match(/(?:api_key|key|access_token|token)["'=:\s]+([^&"'\s]+)/i);
    return keyMatch ? keyMatch[1].trim() : "";
  }

  function parseCallbackHash() {
    const title = qs("[data-callback-title]");
    const message = qs("[data-callback-message]");
    const action = qs("[data-callback-action]");
    if (!title || !message) return;
    const isCallbackPage = window.location.pathname.endsWith("/callback");
    if (!isCallbackPage && !window.location.hash) return;

    const apiKey = extractApiKeyFromCallback();

    if (apiKey) {
      localStorage.setItem(USER_KEY_STORAGE, apiKey);
      title.textContent = t("callback.connected_title", "Pollinations connected");
      message.textContent = t("callback.connected_message", "Your user key was saved locally in this browser.");
      if (action) action.hidden = false;
      updateConnectionUi();
      window.setTimeout(() => {
        window.location.href = dashboardUrlForStoredLanguage();
      }, 900);
      return;
    }

    title.textContent = title.textContent || t("callback.incomplete_title", "Connection incomplete");
    message.textContent = t("callback.incomplete_message", "No API key was found in the callback URL. Please try connecting again.");
    if (action) {
      action.hidden = false;
      action.textContent = t("buttons.back_to_dashboard", "Back to Dashboard");
    }
  }

  function dashboardUrlForStoredLanguage() {
    const lang = localStorage.getItem(LANGUAGE_STORAGE) || window.CURRENT_LANG || "en";
    return (window.LANGUAGE_DASHBOARD_URLS && window.LANGUAGE_DASHBOARD_URLS[lang]) || window.DASHBOARD_URL || "/dashboard";
  }

  function setLoading(isLoading) {
    const button = qs("[data-generate-button]");
    if (!button) return;
    button.disabled = isLoading;
    button.classList.toggle("is-loading", isLoading);
  }

  function setGenerationStatus({ visible = true, state = "working", attempt = 1, max = GENERATE_MAX_RETRIES, message } = {}) {
    const status = qs("[data-generation-status]");
    if (!status) return;

    status.hidden = !visible;
    if (!visible) return;

    const title = qs("[data-generation-status-title]", status);
    const messageNode = qs("[data-generation-status-message]", status);
    const attemptNode = qs("[data-generation-status-attempt]", status);

    status.dataset.state = state;
    if (title) title.textContent = t("dashboard.generation_status_title", "Generating your pack");

    const defaultMessage = state === "retrying"
      ? t("dashboard.generation_status_retrying", "Still working. Retrying automatically.")
      : state === "failed"
        ? t("dashboard.generation_status_failed", "Generation could not finish after 3 automatic retries.")
        : attempt === GENERATE_ATTEMPT_LIMIT
          ? t("dashboard.generation_status_final_attempt", "Final attempt in progress.")
          : t("dashboard.generation_status_message", "Pollinations is creating your content, image previews, and media links. If something fails, CreatorPack will retry automatically up to 3 times.");

    if (messageNode) messageNode.textContent = message || defaultMessage;
    if (attemptNode) {
      const retry = Math.max(0, Math.min(GENERATE_MAX_RETRIES, attempt - 1));
      const template = retry === 0 && state === "working"
        ? t("dashboard.generation_status_retry_available", "Automatic retries available: {max}")
        : t("dashboard.generation_status_attempt", "Retry {retry} of {max}");
      attemptNode.textContent = interpolate(template, {
        attempt,
        retry,
        max,
      });
    }
  }

  function formPayload(form) {
    const data = new FormData(form);
    return {
      user_key: getUserKey(),
      niche: data.get("niche"),
      audience: data.get("audience"),
      platform: data.get("platform"),
      goal: data.get("goal"),
      tone: data.get("tone"),
      language: data.get("language"),
      ideas_count: Number(data.get("ideas_count") || 10),
    };
  }

  function shouldRetryGeneration(error, attempt) {
    if (attempt >= GENERATE_ATTEMPT_LIMIT) return false;
    if (!error.status) return true;
    return error.status === 429 || error.status >= 500;
  }

  async function requestGenerationWithRetries(payload) {
    let lastError = null;

    for (let attempt = 1; attempt <= GENERATE_ATTEMPT_LIMIT; attempt += 1) {
      setGenerationStatus({ state: "working", attempt });

      try {
        const response = await fetch(window.API_GENERATE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          const error = new Error(data.message || t("toast.generation_failed", "Generation failed. Please try again."));
          error.status = response.status;
          throw error;
        }

        return data;
      } catch (error) {
        lastError = error;
        if (!shouldRetryGeneration(error, attempt)) {
          throw error;
        }

        setGenerationStatus({ state: "retrying", attempt: attempt + 1 });
        await sleep(1200 * attempt);
      }
    }

    throw lastError || new Error(t("toast.generation_failed", "Generation failed. Please try again."));
  }

  async function handleGenerate(event) {
    event.preventDefault();
    const form = event.currentTarget;

    if (!getUserKey()) {
      showToast(t("toast.missing_key", "Connect your Pollinations account first"), "error");
      return;
    }

    setLoading(true);
    setGenerationStatus({ state: "working", attempt: 1 });
    const payload = formPayload(form);
    try {
      const data = await requestGenerationWithRetries(payload);
      localStorage.setItem(LAST_RESULT_STORAGE, JSON.stringify(data.content_pack));
      saveGeneratedJob(data.content_pack, payload);
      window.location.href = window.RESULTS_URL || "/results";
    } catch (error) {
      setGenerationStatus({ state: "failed", attempt: GENERATE_ATTEMPT_LIMIT, message: error.message });
      showToast(error.message, "error");
    } finally {
      setLoading(false);
    }
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function copyButton(text) {
    return `<button class="copy-button" type="button" data-copy="${escapeHtml(text)}">${escapeHtml(t("buttons.copy", "Copy"))}</button>`;
  }

  function renderList(title, items) {
    const rows = (items || [])
      .map((item) => {
        const value = typeof item === "string" ? item : [item.title, item.angle, item.format].filter(Boolean).join(" - ");
        return `<li><span>${escapeHtml(value)}</span>${copyButton(value)}</li>`;
      })
      .join("");
    return `<section class="result-card"><h2>${escapeHtml(title)}</h2><ul class="result-list">${rows}</ul></section>`;
  }

  function renderScripts(scripts) {
    const rows = (scripts || [])
      .map((script) => {
        const beats = (script.beats || []).map((beat) => `- ${beat}`).join("\n");
        const text = `${script.title}\nHook: ${script.hook}\n${beats}\nCTA: ${script.cta}`;
        return `
          <article class="script-item">
            <div>
              <h3>${escapeHtml(script.title)}</h3>
              <p><strong>Hook:</strong> ${escapeHtml(script.hook)}</p>
              <ul>${(script.beats || []).map((beat) => `<li>${escapeHtml(beat)}</li>`).join("")}</ul>
              <p><strong>CTA:</strong> ${escapeHtml(script.cta)}</p>
            </div>
            ${copyButton(text)}
          </article>
        `;
      })
      .join("");
    return `<section class="result-card wide"><h2>${escapeHtml(t("results.short_scripts", "Short Video Scripts"))}</h2><div class="script-list">${rows}</div></section>`;
  }

  function renderVoiceover(voiceover) {
    const title = voiceover?.title || t("results.voiceover_script", "Voiceover Script");
    const script = voiceover?.script || "";
    const duration = voiceover?.duration_seconds ? `${voiceover.duration_seconds}s` : "";
    const text = [title, duration, script].filter(Boolean).join("\n");

    return `
      <section class="result-card audio-card">
        <h2>${escapeHtml(t("results.voiceover_script", "Voiceover Script"))}</h2>
        <h3>${escapeHtml(title)}</h3>
        ${duration ? `<p><strong>${escapeHtml(t("results.duration", "Duration"))}:</strong> ${escapeHtml(duration)}</p>` : ""}
        <p>${escapeHtml(script)}</p>
        <div class="media-actions">${copyButton(text)}</div>
      </section>
    `;
  }

  function renderCalendar(calendar) {
    const rows = (calendar || [])
      .map((item) => {
        const text = `${item.day}: ${item.post} (${item.goal})`;
        return `
          <li>
            <span><strong>${escapeHtml(item.day)}</strong> ${escapeHtml(item.post)} <em>${escapeHtml(item.goal)}</em></span>
            ${copyButton(text)}
          </li>
        `;
      })
      .join("");
    return `<section class="result-card wide"><h2>${escapeHtml(t("results.calendar", "7-Day Content Calendar"))}</h2><ul class="result-list">${rows}</ul></section>`;
  }

  function renderPollenSummary(pack) {
    const status = pack.pollen_status || {};
    if (!status.image_model && status.balance === undefined && status.balance_after === undefined) return "";

    const balanceValue = status.balance_after ?? status.balance;
    const balanceText = Number.isFinite(Number(balanceValue)) ? `${formatPollen(balanceValue)} Pollen` : "--";
    const imageModel = status.image_model || {};
    const created = Number(status.images_created ?? (pack.image_previews || []).filter((item) => item.status === "ready").length);
    const requested = Number(status.images_requested ?? (pack.image_prompts || []).slice(0, 5).length);
    const notCreated = Math.max(0, Number(status.images_not_created ?? requested - created));

    return `
      <section class="result-card pollinations-summary">
        <h2>${escapeHtml(t("results.pollen_title", "Pollinations status"))}</h2>
        <dl>
          <div><dt>${escapeHtml(t("results.pollen_balance", "Pollen balance"))}</dt><dd>${escapeHtml(balanceText)}</dd></div>
          <div><dt>${escapeHtml(t("results.pollen_model", "Image model"))}</dt><dd>${escapeHtml(imageModel.name || "flux")}</dd></div>
          <div><dt>${escapeHtml(t("results.images_created", "Images created"))}</dt><dd>${escapeHtml(`${created}/${requested}`)}</dd></div>
          <div><dt>${escapeHtml(t("results.images_not_created", "Images not created"))}</dt><dd>${escapeHtml(String(notCreated))}</dd></div>
        </dl>
      </section>
    `;
  }

  function renderImagePreview(item) {
    const isReady = item.status === "ready" && item.url;
    const statusLabel = item.status === "skipped"
      ? t("results.image_status_skipped", "Skipped to protect your remaining Pollen")
      : t("results.image_status_failed", "Image could not be created");
    const fallback = `
      <div class="image-fallback" data-image-fallback ${isReady ? "hidden" : ""}>
        <strong>${escapeHtml(statusLabel)}</strong>
        <p>${escapeHtml(item.message || t("results.favorite_llm_hint", "Copy this prompt and create the image in your favorite image LLM."))}</p>
      </div>
    `;

    return `
      <article class="image-preview" data-image-status="${escapeHtml(item.status || "failed")}">
        ${isReady ? `<img src="${escapeHtml(item.url)}" alt="${escapeHtml(item.prompt)}" loading="lazy" data-generated-image>` : ""}
        ${fallback}
        <p>${escapeHtml(item.prompt)}</p>
        <div class="media-actions">
          ${copyButton(item.prompt)}
          ${isReady ? `<a class="mini-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener">${escapeHtml(t("buttons.open", "Open"))}</a>` : ""}
        </div>
      </article>
    `;
  }

  function renderMedia(pack) {
    const previewItems = (pack.image_previews && pack.image_previews.length)
      ? pack.image_previews
      : (pack.image_prompts || []).slice(0, 5).map((prompt) => ({
          prompt,
          status: "failed",
          message: t("results.favorite_llm_hint", "Copy this prompt and create the image in your favorite image LLM."),
        }));
    const images = previewItems.map(renderImagePreview).join("");

    const audio = pack.audio_voiceover || {};
    return `
      <section class="result-card wide">
        <h2>${escapeHtml(t("results.image_previews", "Image Previews"))}</h2>
        <div class="image-grid">${images}</div>
      </section>
      <section class="result-card audio-card">
        <h2>${escapeHtml(t("results.audio_voiceover", "Audio Voiceover"))}</h2>
        <p>${escapeHtml(audio.text || "")}</p>
        <div class="media-actions">
          ${copyButton(audio.url || "")}
          <a class="mini-link" href="${escapeHtml(audio.url || "#")}" target="_blank" rel="noopener">${escapeHtml(t("buttons.open_audio", "Open Audio"))}</a>
        </div>
      </section>
    `;
  }

  function markdownForPack(pack) {
    const lines = [`# ${t("results.markdown_title", "CreatorPack AI Content Pack")}`, ""];
    const addList = (title, items) => {
      lines.push(`## ${title}`, "");
      (items || []).forEach((item) => {
        if (typeof item === "string") {
          lines.push(`- ${item}`);
        } else {
          lines.push(`- ${[item.title, item.angle, item.format].filter(Boolean).join(" - ")}`);
        }
      });
      lines.push("");
    };

    addList(t("results.post_ideas", "Post Ideas"), pack.post_ideas);
    addList(t("results.viral_hooks", "Viral Hooks"), pack.viral_hooks);
    addList(t("results.captions", "Captions"), pack.captions);

    lines.push(`## ${t("results.short_scripts", "Short Video Scripts")}`, "");
    (pack.short_video_scripts || []).forEach((script) => {
      lines.push(`### ${script.title || "Script"}`);
      lines.push(`Hook: ${script.hook || ""}`);
      (script.beats || []).forEach((beat) => lines.push(`- ${beat}`));
      lines.push(`CTA: ${script.cta || ""}`, "");
    });

    addList(t("results.image_prompts", "Image Prompts"), pack.image_prompts);

    lines.push(`## ${t("results.voiceover_script", "Voiceover Script")}`, "");
    lines.push(`### ${pack.voiceover_script?.title || t("results.voiceover", "Voiceover")}`);
    lines.push(pack.voiceover_script?.script || "", "");

    lines.push(`## ${t("results.calendar", "7-Day Content Calendar")}`, "");
    (pack.content_calendar || []).forEach((item) => {
      lines.push(`- ${item.day}: ${item.post} (${item.goal})`);
    });
    lines.push("", `## ${t("results.audio_voiceover", "Audio Voiceover")}`, pack.audio_voiceover?.url || "");
    return lines.join("\n");
  }

  function downloadMarkdown(pack) {
    const blob = new Blob([markdownForPack(pack)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "creatorpack-ai-content-pack.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function renderResults() {
    const root = qs("[data-results-root]");
    const empty = qs("[data-empty-results]");
    if (!root) return;

    const raw = localStorage.getItem(LAST_RESULT_STORAGE);
    if (!raw) {
      if (empty) empty.hidden = false;
      root.innerHTML = "";
      return;
    }

    try {
      const pack = JSON.parse(raw);
      window.creatorpackCurrentResult = pack;
      if (empty) empty.hidden = true;
      root.innerHTML = [
        renderPollenSummary(pack),
        renderList(t("results.post_ideas", "Post Ideas"), pack.post_ideas),
        renderList(t("results.viral_hooks", "Viral Hooks"), pack.viral_hooks),
        renderList(t("results.captions", "Captions"), pack.captions),
        renderScripts(pack.short_video_scripts),
        renderList(t("results.image_prompts", "Image Prompts"), pack.image_prompts),
        renderVoiceover(pack.voiceover_script),
        renderCalendar(pack.content_calendar),
        renderMedia(pack),
      ].join("");
    } catch (error) {
      if (empty) empty.hidden = false;
      root.innerHTML = "";
    }
  }

  function setupCookieBanner() {
    const banner = qs("[data-cookie-banner]");
    if (!banner) return;
    banner.hidden = Boolean(localStorage.getItem(COOKIE_STORAGE));
  }

  function setCookieChoice(choice) {
    localStorage.setItem(COOKIE_STORAGE, choice);
    const banner = qs("[data-cookie-banner]");
    if (banner) banner.hidden = true;
  }

  document.addEventListener("click", async (event) => {
    const menuButton = event.target.closest("[data-user-menu-button]");
    if (menuButton) {
      const panel = qs("[data-user-menu-panel]");
      const willOpen = panel?.hidden !== false;
      if (panel) panel.hidden = !willOpen;
      menuButton.setAttribute("aria-expanded", willOpen ? "true" : "false");
      renderUserMenu();
      return;
    }

    const historyButton = event.target.closest("[data-history-item]");
    if (historyButton) {
      const item = readHistory().find((entry) => entry.id === historyButton.dataset.historyItem);
      if (item?.pack) {
        localStorage.setItem(LAST_RESULT_STORAGE, JSON.stringify(item.pack));
        closeUserMenu();
        window.location.href = window.RESULTS_URL || "/results";
      }
      return;
    }

    const cookieAccept = event.target.closest("[data-cookie-accept]");
    if (cookieAccept) {
      setCookieChoice("accepted");
      return;
    }

    const cookieReject = event.target.closest("[data-cookie-reject]");
    if (cookieReject) {
      setCookieChoice("rejected");
      return;
    }

    const connectLink = event.target.closest("[data-connect-link]");
    if (connectLink && connectLink.dataset.disconnect === "true") {
      event.preventDefault();
      localStorage.removeItem(USER_KEY_STORAGE);
      updateConnectionUi();
      showToast(t("toast.disconnected", "Pollinations disconnected."), "success");
      return;
    }

    if (connectLink) {
      localStorage.setItem(LANGUAGE_STORAGE, window.CURRENT_LANG || "en");
    }

    const copy = event.target.closest("[data-copy]");
    if (copy) {
      await navigator.clipboard.writeText(copy.dataset.copy || "");
      showToast(t("toast.copied", "Copied to clipboard."), "success");
    }

    const download = event.target.closest("[data-download-markdown]");
    if (download) {
      if (!window.creatorpackCurrentResult) {
        showToast(t("toast.no_pack", "No content pack to download yet."), "error");
        return;
      }
      downloadMarkdown(window.creatorpackCurrentResult);
    }

    const clearResults = event.target.closest("[data-clear-results]");
    if (clearResults) {
      localStorage.removeItem(LAST_RESULT_STORAGE);
      window.creatorpackCurrentResult = null;
      renderResults();
      showToast(t("toast.cleared", "Content cleared."), "success");
    }

    if (!event.target.closest("[data-user-menu]")) {
      closeUserMenu();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeUserMenu();
    }
  });

  document.addEventListener("error", (event) => {
    const image = event.target.closest?.("[data-generated-image]");
    if (!image) return;
    const card = image.closest(".image-preview");
    const fallback = card ? qs("[data-image-fallback]", card) : null;
    image.remove();
    if (fallback) fallback.hidden = false;
    if (card) card.dataset.imageStatus = "failed";
  }, true);

  document.addEventListener("DOMContentLoaded", () => {
    updateConnectionUi();
    parseCallbackHash();
    renderResults();
    renderUserMenu();
    setupCookieBanner();
    refreshPollenStatus();
    qsa("[data-generate-form]").forEach((form) => form.addEventListener("submit", handleGenerate));
  });
})();
