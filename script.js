// Navigation, footer year and enquiry form behaviour.

// Mobile navigation
const menuButton = document.querySelector(".menu-toggle");
const navigation = document.querySelector(".main-nav");

if (menuButton && navigation) {
  const setOpen = (open) => {
    navigation.classList.toggle("open", open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute(
      "aria-label",
      open ? "Close navigation" : "Open navigation",
    );
  };

  menuButton.addEventListener("click", () =>
    setOpen(!navigation.classList.contains("open")),
  );
  navigation
    .querySelectorAll("a")
    .forEach((link) => link.addEventListener("click", () => setOpen(false)));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navigation.classList.contains("open")) {
      setOpen(false);
      menuButton.focus();
    }
  });
}

// Footer year
const year = document.querySelector("#year");
if (year) year.textContent = new Date().getFullYear();

// Enquiry form. The form only exists when site.config.json has a form
// endpoint (data-endpoint) and/or an email address (data-email).
const form = document.querySelector("#enquiry-form");

if (form) {
  const note = document.querySelector("#form-note");
  const submit = form.querySelector('button[type="submit"]');

  const say = (message, isError = false) => {
    if (!note) return;
    note.textContent = message;
    note.classList.toggle("is-error", isError);
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    // Honeypot: real visitors never fill this field.
    if (form.elements._gotcha && form.elements._gotcha.value) return;

    const { endpoint, email } = form.dataset;
    const data = new FormData(form);

    if (endpoint) {
      submit.disabled = true;
      say("Sending your enquiry…");
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          body: data,
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        form.reset();
        say("Thank you. Your enquiry has been sent and we will follow up.");
      } catch (error) {
        say(
          "Sorry, your enquiry could not be sent. Please try again in a moment.",
          true,
        );
      } finally {
        submit.disabled = false;
      }
      return;
    }

    if (email) {
      if (!email) { document.getElementById("form-note").textContent = "Contact details aren’t set up yet, so this message wasn’t sent."; return; }
      const subject = `Website enquiry: ${data.get("interest")}`;
      const body = [
        `Name: ${data.get("name")}`,
        `Email: ${data.get("email")}`,
        "",
        data.get("message"),
      ].join("\r\n");
      window.location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      say(
        `Your email app should open with the enquiry ready to send. If it does not, write to ${email}.`,
      );
    }
  });
}

// Project portfolio: entrance reveal, trade filters and full-size viewer.
(() => {
  const grids = document.querySelectorAll(".project-grid");
  if (!grids.length) return;

  // One entrance per grid, skipped for reduced-motion visitors.
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!calm && "IntersectionObserver" in window) {
    const watcher = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-in");
          watcher.unobserve(entry.target);
        }),
      { threshold: 0.15 },
    );
    grids.forEach((grid) => {
      grid.classList.add("reveal-ready");
      watcher.observe(grid);
    });
  }

  // Trade filters (portfolio page only).
  const filters = document.querySelector(".project-filters");
  if (filters) {
    filters.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-filter]");
      if (!button) return;
      const wanted = button.dataset.filter;
      filters
        .querySelectorAll("button")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      document.querySelectorAll(".project-card").forEach((card) => {
        card.hidden = wanted !== "all" && card.dataset.trade !== wanted;
      });
    });
  }

  // Viewer: opens the full-size photograph; without JS the link opens the file.
  let viewer;
  let items = [];
  let index = 0;

  const build = () => {
    viewer = document.createElement("dialog");
    viewer.className = "project-viewer";
    viewer.setAttribute("aria-label", "Project photograph");
    viewer.innerHTML =
      '<figure><img alt="" /><figcaption><strong></strong><span></span><p></p></figcaption></figure>' +
      '<button type="button" class="pv-close" aria-label="Close">✕</button>' +
      '<button type="button" class="pv-prev" aria-label="Previous project">←</button>' +
      '<button type="button" class="pv-next" aria-label="Next project">→</button>';
    document.body.appendChild(viewer);
    viewer.querySelector(".pv-close").addEventListener("click", () => viewer.close());
    viewer.querySelector(".pv-prev").addEventListener("click", () => show(index - 1));
    viewer.querySelector(".pv-next").addEventListener("click", () => show(index + 1));
    viewer.addEventListener("click", (event) => {
      if (event.target === viewer) viewer.close();
    });
    viewer.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") show(index - 1);
      if (event.key === "ArrowRight") show(index + 1);
    });
    viewer.addEventListener("close", () => document.body.style.removeProperty("overflow"));
  };

  const show = (next) => {
    index = (next + items.length) % items.length;
    const link = items[index];
    const photo = link.querySelector("img");
    viewer.querySelector("img").src = link.href;
    viewer.querySelector("img").alt = photo ? photo.alt : "";
    viewer.querySelector("strong").textContent = link.dataset.title || "";
    viewer.querySelector("span").textContent = link.dataset.detail || "";
    viewer.querySelector("p").textContent = link.dataset.scope || "";
    const single = items.length < 2;
    viewer.querySelector(".pv-prev").hidden = single;
    viewer.querySelector(".pv-next").hidden = single;
  };

  grids.forEach((grid) =>
    grid.addEventListener("click", (event) => {
      const link = event.target.closest(".project-card a");
      if (!link || typeof HTMLDialogElement === "undefined") return;
      event.preventDefault();
      if (!viewer) build();
      items = [...grid.querySelectorAll(".project-card:not([hidden]) a")];
      viewer.showModal();
      document.body.style.overflow = "hidden";
      show(items.indexOf(link));
    }),
  );
})();
