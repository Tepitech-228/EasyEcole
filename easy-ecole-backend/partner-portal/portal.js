(() => {
  const apiBase = new URL("/api/v1", window.location.origin);
  const loginPanel = document.getElementById("login-panel");
  const workspace = document.getElementById("workspace");
  const loginForm = document.getElementById("login-form");
  const loginButton = document.getElementById("login-button");
  const loginError = document.getElementById("login-error");
  const partnerName = document.getElementById("partner-name");
  const partnerPhoto = document.getElementById("partner-photo");
  const routeList = document.getElementById("route-list");
  let accessToken = "";

  function showError(element, message) {
    element.textContent = message;
    element.hidden = false;
  }

  function routeCard(route) {
    const card = document.createElement("section");
    card.className = "route";

    const heading = document.createElement("h2");
    heading.textContent = `${route.method} ${route.path}`;
    card.appendChild(heading);

    const description = document.createElement("p");
    description.className = "muted";
    description.textContent = `${route.description} · Autorisation : ${route.scope}`;
    card.appendChild(description);

    const keyLabel = document.createElement("label");
    keyLabel.textContent = "Clé secrète de cette route";
    const keyInput = document.createElement("input");
    keyInput.type = "password";
    keyInput.autocomplete = "off";
    keyInput.placeholder = "Saisissez la clé remise par l’administration";
    keyLabel.appendChild(keyInput);
    card.appendChild(keyLabel);

    const queryLabel = document.createElement("label");
    queryLabel.textContent = "Paramètres facultatifs";
    const queryInput = document.createElement("input");
    queryInput.type = "text";
    queryInput.autocomplete = "off";
    queryInput.placeholder = "Exemple : page=1&limit=20";
    queryLabel.appendChild(queryInput);
    card.appendChild(queryLabel);

    const result = document.createElement("pre");
    result.hidden = true;
    card.appendChild(result);

    const callButton = document.createElement("button");
    callButton.type = "button";
    callButton.textContent = "Appeler cette route";
    callButton.addEventListener("click", async () => {
      result.hidden = false;
      result.textContent = "Requête en cours…";
      callButton.disabled = true;
      try {
        const target = new URL(route.path, window.location.origin);
        if (target.origin !== window.location.origin || !target.pathname.startsWith("/api/v1/external/v1/")) {
          throw new Error("Route refusée par le portail.");
        }
        const query = new URLSearchParams(queryInput.value.replace(/^\?/, ""));
        query.forEach((value, key) => target.searchParams.set(key, value));
        const response = await fetch(target, {
          method: route.method,
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "X-Route-Key-ID": route.routeKeyId,
            "X-Route-Key": keyInput.value,
          },
        });
        const body = await response.text();
        let formatted = body;
        try {
          formatted = JSON.stringify(JSON.parse(body), null, 2);
        } catch (_error) {
          // Keep the response text when it is not JSON.
        }
        result.textContent = `HTTP ${response.status}\n${formatted}`;
      } catch (error) {
        result.textContent = error instanceof Error ? error.message : "La requête a échoué.";
      } finally {
        keyInput.value = "";
        callButton.disabled = false;
      }
    });
    card.appendChild(callButton);
    return card;
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginError.hidden = true;
    loginButton.disabled = true;
    try {
      const response = await fetch(new URL(`${apiBase.pathname}/partner/login`, apiBase.origin), {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: document.getElementById("username").value,
          password: document.getElementById("password").value,
        }),
      });
      const body = await response.json();
      if (!response.ok || !body.success) {
        throw new Error(body.error?.message || "Connexion refusée.");
      }
      accessToken = body.access_token;
      partnerName.textContent = body.application.name;
      if (typeof body.photo_data_uri === "string" &&
          /^data:image\/(?:jpeg|png|webp);base64,/.test(body.photo_data_uri)) {
        partnerPhoto.src = body.photo_data_uri;
        partnerPhoto.hidden = false;
      } else {
        partnerPhoto.removeAttribute("src");
        partnerPhoto.hidden = true;
      }
      routeList.replaceChildren(...body.routes.map(routeCard));
      loginPanel.hidden = true;
      workspace.hidden = false;
      document.getElementById("password").value = "";
    } catch (error) {
      showError(loginError, error instanceof Error ? error.message : "Connexion impossible.");
    } finally {
      loginButton.disabled = false;
    }
  });

  document.getElementById("logout-button").addEventListener("click", () => {
    accessToken = "";
    routeList.replaceChildren();
    partnerPhoto.removeAttribute("src");
    partnerPhoto.hidden = true;
    loginForm.reset();
    loginPanel.hidden = false;
    workspace.hidden = true;
  });
})();
