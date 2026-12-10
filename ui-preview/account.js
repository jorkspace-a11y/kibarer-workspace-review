(() => {
  const shell = document.getElementById("workspace-app");
  const auth = document.getElementById("auth-screen");
  const panel = document.getElementById("auth-panel");
  const accountButton = document.getElementById("account-button");
  const accountPanel = document.getElementById("account-panel");
  const passwordDialog = document.getElementById("password-dialog");
  const passwordForm = document.getElementById("change-password-form");
  const passwordFeedback = document.getElementById("password-error");
  const demoAccount = { name: "Demo User", email: "demo@kibarer.example" };
  const demoPassword = "DemoPass123!";
  const accounts = new Map([[demoAccount.email, demoAccount]]);
  let activeAccount;
  let passwordTrigger;

  function showAuth(mode = "signin", focus = false) {
    const signup = mode === "signup";
    const title = signup ? "Create account" : "Sign in";
    shell.hidden = true;
    auth.hidden = false;
    panel.innerHTML = `
      <img class="auth-logo" src="assets/kibarer-property.png" alt="Kibarer Property">
      <h1 id="auth-title" tabindex="-1">${title}</h1>
      <p class="auth-note">Preview only. Use test details.</p>
      <form class="auth-form" id="auth-form" method="post" data-mode="${mode}">
        ${signup ? `<label class="field" for="auth-name">Full name
          <input id="auth-name" name="name" autocomplete="off" maxlength="80" required>
        </label>` : ""}
        <label class="field" for="auth-email">Email
          <input id="auth-email" name="email" type="email" autocomplete="off" autocapitalize="none" maxlength="254" required>
        </label>
        <div class="field">
          <label for="auth-password">Password</label>
          <div class="auth-password">
            <input id="auth-password" name="password" type="password" autocomplete="new-password"
              ${signup ? 'minlength="8" aria-describedby="auth-password-hint"' : ""} maxlength="128" required>
            <button type="button" class="auth-show" data-auth-action="password" aria-controls="auth-password" aria-pressed="false">Show</button>
          </div>
          ${signup ? '<small id="auth-password-hint">At least 8 characters.</small>' : ""}
        </div>
        <p class="auth-error" id="auth-error" role="alert"></p>
        <button type="submit" class="btn primary">${title}</button>
        ${signup ? "" : '<button type="button" class="btn" data-auth-action="demo">Use demo account</button>'}
      </form>
      <div class="auth-footer">
        ${signup ? '<button type="button" class="auth-link" data-auth-action="signin">Sign in</button>' :
          '<button type="button" class="auth-link" data-auth-action="signup">Create account</button>'}
      </div>`;
    if (focus) document.getElementById("auth-title").focus({ preventScroll: true });
  }

  function setAccountMenu(open) {
    accountPanel.hidden = !open;
    accountButton.setAttribute("aria-expanded", String(open));
  }

  function enterWorkspace(account) {
    activeAccount = account;
    document.getElementById("account-initial").textContent = Array.from(account.name)[0].toUpperCase();
    document.getElementById("account-button-name").textContent = account.name;
    document.getElementById("account-name").textContent = account.name;
    document.getElementById("account-email").textContent = account.email;
    setAccountMenu(false);
    auth.hidden = true;
    panel.replaceChildren();
    shell.hidden = false;
    rememberSession();
    render();
    document.getElementById("main").focus({ preventScroll: true });
  }

  async function passwordDigest(password, salt) {
    const bytes = new TextEncoder().encode(salt + password);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).join(",");
  }

  async function passwordMatches(account, password) {
    if (!account) return false;
    if (account.digest) return (await passwordDigest(password, account.salt)) === account.digest;
    return account === demoAccount && password === demoPassword;
  }

  panel.addEventListener("click", (event) => {
    const button = event.target.closest("[data-auth-action]");
    if (!button) return;
    const action = button.dataset.authAction;
    if (action === "password") {
      const password = document.getElementById("auth-password");
      const visible = password.type === "password";
      password.type = visible ? "text" : "password";
      button.textContent = visible ? "Hide" : "Show";
      button.setAttribute("aria-pressed", String(visible));
    } else if (action === "demo") {
      enterWorkspace(demoAccount);
    } else {
      showAuth(action, true);
    }
  });

  panel.addEventListener("submit", async (event) => {
    if (event.target.id !== "auth-form") return;
    event.preventDefault();
    const form = event.target;
    const fields = new FormData(form);
    const email = fields.get("email").trim().toLowerCase();
    const password = fields.get("password");
    const feedback = document.getElementById("auth-error");
    const submit = form.querySelector('button[type="submit"]');
    feedback.textContent = "";
    submit.disabled = true;
    try {
      let account = accounts.get(email);
      if (form.dataset.mode === "signup") {
        const name = fields.get("name").trim();
        if (!name) {
          feedback.textContent = "Enter your name.";
          form.elements.namedItem("name").focus();
          return;
        }
        if (account) {
          feedback.textContent = "This email is already registered.";
          form.elements.namedItem("email").focus();
          return;
        }
        const salt = crypto.randomUUID();
        account = { name, email, salt, digest: await passwordDigest(password, salt) };
        accounts.set(email, account);
      } else if (!(await passwordMatches(account, password))) {
        feedback.textContent = "Email or password is incorrect.";
        return;
      }
      if (form.isConnected) enterWorkspace(account);
    } catch {
      feedback.textContent = "Open the preview in a browser to continue.";
    } finally {
      submit.disabled = false;
    }
  });

  accountButton.addEventListener("click", () => setAccountMenu(accountPanel.hidden));
  document.addEventListener("click", (event) => {
    const passwordButton = event.target.closest("[data-change-password]");
    if (passwordButton && activeAccount) {
      passwordTrigger = accountPanel.contains(passwordButton) ? accountButton : passwordButton;
      const hint = document.getElementById("demo-password-hint");
      hint.hidden = activeAccount !== demoAccount || Boolean(demoAccount.digest);
      hint.textContent = hint.hidden ? "" : `Demo password: ${demoPassword}`;
      setAccountMenu(false);
      passwordDialog.showModal();
    }
    if (!accountPanel.hidden && !event.target.closest(".account")) setAccountMenu(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !accountPanel.hidden) {
      setAccountMenu(false);
      accountButton.focus();
    }
  });
  window.addEventListener("hashchange", () => {
    setAccountMenu(false);
    if (passwordDialog.open) passwordDialog.close();
  });
  document.getElementById("password-cancel").addEventListener("click", () => passwordDialog.close());
  passwordDialog.addEventListener("close", () => {
    passwordForm.reset();
    passwordFeedback.textContent = "";
    if (passwordTrigger?.isConnected) passwordTrigger.focus();
  });

  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const account = activeAccount;
    if (!account) return;
    const fields = new FormData(passwordForm);
    const current = fields.get("current");
    const replacement = fields.get("replacement");
    const submit = passwordForm.querySelector('button[type="submit"]');
    passwordFeedback.textContent = "";
    if (replacement !== fields.get("confirmation")) {
      passwordFeedback.textContent = "The new passwords don’t match.";
      passwordForm.elements.namedItem("confirmation").focus();
      return;
    }
    if (replacement === current) {
      passwordFeedback.textContent = "Choose a different new password.";
      passwordForm.elements.namedItem("replacement").focus();
      return;
    }
    submit.disabled = true;
    try {
      if (!(await passwordMatches(account, current))) {
        passwordFeedback.textContent = "Current password is incorrect.";
        passwordForm.elements.namedItem("current").focus();
        return;
      }
      const salt = crypto.randomUUID();
      const digest = await passwordDigest(replacement, salt);
      if (!passwordDialog.open || account !== activeAccount) return;
      Object.assign(account, { salt, digest });
      rememberSession();
      passwordDialog.close();
      announce("Password changed.");
    } catch {
      passwordFeedback.textContent = "Couldn’t change the password. Try again.";
    } finally {
      submit.disabled = false;
    }
  });

  document.getElementById("sign-out").addEventListener("click", () => {
    activeAccount = undefined;
    setAccountMenu(false);
    history.replaceState(null, "", "#builder");
    rememberSession();
    showAuth("signin", true);
  });

  function rememberSession() {
    try {
      sessionStorage.setItem("kibarer-review-accounts", JSON.stringify([...accounts.values()]));
      if (activeAccount) sessionStorage.setItem("kibarer-review-user", activeAccount.email);
      else sessionStorage.removeItem("kibarer-review-user");
    } catch {}
  }

  function restoreSession() {
    try {
      for (const account of JSON.parse(sessionStorage.getItem("kibarer-review-accounts") || "[]")) {
        if (account.email === demoAccount.email) Object.assign(demoAccount, account);
        else accounts.set(account.email, account);
      }
      return accounts.get(sessionStorage.getItem("kibarer-review-user"));
    } catch {}
  }

  const savedAccount = restoreSession();
  if (savedAccount) enterWorkspace(savedAccount);
  else showAuth();
})();
