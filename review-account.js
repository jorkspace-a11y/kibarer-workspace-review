const signInButton = document.getElementById("review-sign-in");
const signInDialog = document.getElementById("review-sign-in-dialog");
const reviewAccountButton = document.getElementById("review-account-button");
const reviewAccountMenu = document.getElementById("review-account-menu");

function setReviewAccountMenu(open) {
  reviewAccountMenu.hidden = !open;
  reviewAccountButton.setAttribute("aria-expanded", String(open));
}

function setDemoSession(active) {
  signInButton.hidden = active;
  reviewAccountButton.hidden = !active;
  setReviewAccountMenu(false);
  try {
    if (active) sessionStorage.setItem("kibarer-demo-account", "signed-in");
    else sessionStorage.removeItem("kibarer-demo-account");
  } catch {}
}

signInButton.addEventListener("click", () => {
  signInDialog.returnValue = "";
  signInDialog.showModal();
});

signInDialog.addEventListener("close", () => {
  if (signInDialog.returnValue !== "demo") return;
  setDemoSession(true);
  reviewAccountButton.focus();
  announce("Signed in to the demo.");
});

reviewAccountButton.addEventListener("click", () => {
  setReviewAccountMenu(reviewAccountMenu.hidden);
});

document.getElementById("review-sign-out").addEventListener("click", () => {
  setDemoSession(false);
  signInButton.focus();
  announce("Signed out.");
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".review-account")) setReviewAccountMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || reviewAccountMenu.hidden) return;
  setReviewAccountMenu(false);
  reviewAccountButton.focus();
});
window.addEventListener("hashchange", () => setReviewAccountMenu(false));
try {
  if (sessionStorage.getItem("kibarer-demo-account") === "signed-in") setDemoSession(true);
} catch {}
