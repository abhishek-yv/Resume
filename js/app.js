(function () {
  "use strict";

  const data = window.RESUME_DATA;
  if (!data) return;

  const state = {
    activeSkill: null,
    searchQuery: "",
    viewMode: "resume", // "resume" | "timeline"
    collapsedCompanies: new Set(),
    allCollapsed: false
  };

  // Exact regex matchers per skill from the PDF so filtering never fabricates links
  const SKILL_PATTERNS = {
    Java: /\bJava\b/i,
    "Spring boot": /Spring\s*Boot/i,
    Angular: /\bAngular\b/i,
    Python: /\bPython\b/i,
    Microservices: /\bMicroservices?\b/i,
    JavaScript: /Java\s*Script/i,
    AWS: /\bAWS\b/i,
    "PL/SQL": /\bPL\/SQL\b/i,
    Maven: /\bMaven\b/i,
    Jenkins: /\bJenkins\b/i,
    Eclipse: /\bEclipse\b/i
  };

  const dom = {
    heroHeader: document.getElementById("heroHeader"),
    profileContent: document.getElementById("profileContent"),
    experienceContent: document.getElementById("experienceContent"),
    publicationsContent: document.getElementById("publicationsContent"),
    projectsContent: document.getElementById("projectsContent"),
    skillsContent: document.getElementById("skillsContent"),
    educationContent: document.getElementById("educationContent"),
    certificatesContent: document.getElementById("certificatesContent"),
    interestsContent: document.getElementById("interestsContent"),
    resumeGrid: document.getElementById("resumeGrid"),
    timelineView: document.getElementById("timelineView"),
    timelineContainer: document.getElementById("timelineContainer"),
    filterBanner: document.getElementById("filterBanner"),
    filterSummaryText: document.getElementById("filterSummaryText"),
    jumpMatchBtn: document.getElementById("jumpMatchBtn"),
    shareFilterBtn: document.getElementById("shareFilterBtn"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    toggleAllExpBtn: document.getElementById("toggleAllExpBtn"),
    themeToggle: document.getElementById("themeToggle"),
    printBtn: document.getElementById("printBtn"),
    projectModal: document.getElementById("projectModal"),
    modalTitle: document.getElementById("modalTitle"),
    modalBody: document.getElementById("modalBody"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    toast: document.getElementById("toast"),
    navPills: document.querySelectorAll(".nav-pill"),
    viewBtns: document.querySelectorAll(".view-btn")
  };

  let toastTimer = null;

  /* ========================================================================
     Utilities
     ======================================================================== */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function highlightText(text) {
    const safe = escapeHtml(text);
    const sources = [];

    if (state.searchQuery.trim()) {
      sources.push(escapeRegex(state.searchQuery.trim()));
    }
    if (state.activeSkill && SKILL_PATTERNS[state.activeSkill]) {
      sources.push(SKILL_PATTERNS[state.activeSkill].source);
    }

    if (sources.length === 0) return safe;

    const combined = new RegExp(`(${sources.join("|")})`, "gi");
    return safe.replace(combined, "<mark>$1</mark>");
  }

  function textMatchesFilters(text) {
    const query = state.searchQuery.trim().toLowerCase();
    const skillPattern = state.activeSkill ? SKILL_PATTERNS[state.activeSkill] : null;

    const matchesSearch = !query || text.toLowerCase().includes(query);
    const matchesSkill = !skillPattern || skillPattern.test(text);

    return { matchesSearch, matchesSkill, matchesAll: matchesSearch && matchesSkill };
  }

  function hasActiveFilter() {
    return Boolean(state.activeSkill || state.searchQuery.trim());
  }

  function syncUrlState() {
    try {
      const params = new URLSearchParams();
      if (state.activeSkill) params.set("skill", state.activeSkill);
      if (state.searchQuery.trim()) params.set("q", state.searchQuery.trim());
      if (state.viewMode === "timeline") params.set("view", "timeline");
      const query = params.toString();
      const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
      window.history.replaceState(null, "", nextUrl);
    } catch {
      // Ignore history errors on restricted origins
    }
  }

  function findMatchingSkillForTech(techLabel) {
    const normalized = techLabel.trim().toLowerCase();
    return (
      data.skills.find((s) => s.toLowerCase() === normalized) ||
      data.skills.find((s) => SKILL_PATTERNS[s] && SKILL_PATTERNS[s].test(techLabel)) ||
      null
    );
  }

  function applyTechFilter(techLabel) {
    const matchedSkill = findMatchingSkillForTech(techLabel);
    if (matchedSkill) {
      state.activeSkill = state.activeSkill === matchedSkill ? null : matchedSkill;
    } else {
      const nextQuery = state.searchQuery.trim().toLowerCase() === techLabel.toLowerCase() ? "" : techLabel;
      state.searchQuery = nextQuery;
      dom.searchInput.value = nextQuery;
      dom.clearSearchBtn.classList.toggle("hidden", !nextQuery);
    }
    renderAllDynamic();
  }

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.classList.add("hidden");
    }, 2400);
  }

  async function copyToClipboard(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied to clipboard`);
    } catch {
      const temp = document.createElement("textarea");
      temp.value = text;
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.select();
      document.execCommand("copy");
      document.body.removeChild(temp);
      showToast(`${label} copied to clipboard`);
    }
  }

  /* ========================================================================
     Renderers
     ======================================================================== */
  function renderHeader() {
    const h = data.header;
    dom.heroHeader.innerHTML = `
      <div class="hero-info">
        <h1 class="hero-name">${escapeHtml(h.name)}</h1>
        <p class="hero-title">(${escapeHtml(h.title)})</p>
        <div class="contact-grid">
          <div class="contact-item">
            <span class="contact-badge-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/></svg>
            </span>
            <a href="mailto:${escapeHtml(h.email)}" class="contact-link">${escapeHtml(h.email)}</a>
            <button type="button" class="copy-chip no-print" data-copy="${escapeHtml(h.email)}" data-label="Email">Copy</button>
          </div>

          <div class="contact-item">
            <span class="contact-badge-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>
            </span>
            <a href="tel:${escapeHtml(h.phone)}" class="contact-link">${escapeHtml(h.phone)}</a>
            <button type="button" class="copy-chip no-print" data-copy="${escapeHtml(h.phone)}" data-label="Phone">Copy</button>
          </div>

          <div class="contact-item">
            <span class="contact-badge-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>
            </span>
            <span>${escapeHtml(h.location)}</span>
          </div>

          <div class="contact-item">
            <span class="contact-badge-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.04c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.82 1.1.82 2.22v3.29c0 .32.22.7.82.58A12 12 0 0 0 12 .5z"/></svg>
            </span>
            <a href="${escapeHtml(h.githubUrl)}" target="_blank" rel="noopener noreferrer" class="contact-link">${escapeHtml(h.github)}</a>
          </div>

          <div class="contact-item">
            <span class="contact-badge-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 6c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6 4h-1V8c0-1.1-.9-2-2-2H9c-1.1 0-2 .9-2 2v2H6c-1.1 0-2 .9-2 2v9h16v-9c0-1.1-.9-2-2-2zm-9-2h6v2H9V8zm9 11H6v-7h12v7z"/></svg>
            </span>
            <span>${escapeHtml(h.dob)}</span>
          </div>
        </div>
      </div>

      <div class="hero-avatar-wrap" aria-label="Candidate avatar">
        <div class="avatar-circle" title="${escapeHtml(h.name)}">
          ${
            h.photo
              ? `<img src="${escapeHtml(h.photo)}" alt="${escapeHtml(h.name)}" data-avatar-img />`
              : escapeHtml(h.initials)
          }
        </div>
      </div>
    `;

    const avatarImg = dom.heroHeader.querySelector("[data-avatar-img]");
    if (avatarImg) {
      avatarImg.addEventListener("error", () => {
        const parent = avatarImg.parentElement;
        avatarImg.remove();
        if (parent) parent.textContent = h.initials;
      });
    }

    dom.heroHeader.querySelectorAll(".copy-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        copyToClipboard(btn.dataset.copy, btn.dataset.label);
      });
    });
  }

  function renderProfile() {
    dom.profileContent.innerHTML = `<p class="profile-text">${highlightText(data.profile)}</p>`;
  }

  function renderExperience() {
    const filtering = hasActiveFilter();
    let matchCount = 0;

    const html = data.experience
      .map((company) => {
        const companyBaseText = `${company.company} ${company.role} ${company.period} ${company.location}`;
        let anyEngagementMatches = false;

        const engagementsHtml = company.engagements
          .map((eng) => {
            const engText = `${companyBaseText} ${eng.client} ${eng.title} ${eng.bullets.join(" ")}`;
            const { matchesAll } = textMatchesFilters(engText);
            if (matchesAll) {
              anyEngagementMatches = true;
              matchCount++;
            }
            const dimClass = filtering && !matchesAll ? "is-dimmed" : "";
            return `
              <div class="engagement-block ${dimClass}">
                <h4 class="engagement-title">${highlightText(eng.client)} | ${highlightText(eng.title)}</h4>
                <ul class="bullet-list">
                  ${eng.bullets.map((b) => `<li>${highlightText(b)}</li>`).join("")}
                </ul>
              </div>
            `;
          })
          .join("");

        const cardStateClass = filtering
          ? anyEngagementMatches
            ? "is-match"
            : "is-dimmed"
          : "";
        const collapsedClass = state.collapsedCompanies.has(company.id) ? "collapsed" : "";

        return `
          <article class="exp-company-card ${cardStateClass} ${collapsedClass}" data-company-id="${escapeHtml(company.id)}">
            <div class="exp-company-header">
              <div>
                <h3 class="exp-company-title">
                  ${highlightText(company.company)}, <span class="exp-role-inline">${highlightText(company.role)}</span>
                </h3>
                <div class="exp-meta">${highlightText(company.period)} | ${highlightText(company.location)}</div>
              </div>
              <button
                type="button"
                class="exp-collapse-btn no-print"
                aria-expanded="${!state.collapsedCompanies.has(company.id)}"
                aria-label="Toggle ${escapeHtml(company.company)} details"
                data-toggle-company="${escapeHtml(company.id)}"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                  <polyline points="6 9 12 15 18 9"></polyline>
                </svg>
              </button>
            </div>
            <div class="exp-engagements">
              ${engagementsHtml}
            </div>
          </article>
        `;
      })
      .join("");

    dom.experienceContent.innerHTML = html;

    dom.experienceContent.querySelectorAll("[data-toggle-company]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.toggleCompany;
        if (state.collapsedCompanies.has(id)) {
          state.collapsedCompanies.delete(id);
        } else {
          state.collapsedCompanies.add(id);
        }
        syncToggleAllButton();
        renderExperience();
      });
    });

    return matchCount;
  }

  function renderPublications() {
    const filtering = hasActiveFilter();
    let matchCount = 0;

    dom.publicationsContent.innerHTML = data.publications
      .map((pub) => {
        const { matchesAll } = textMatchesFilters(pub.title);
        if (matchesAll) matchCount++;
        const dimClass = filtering && !matchesAll ? "is-dimmed" : "";
        const actionHtml = pub.url
          ? `<a href="${escapeHtml(pub.url)}" target="_blank" rel="noopener noreferrer" class="pub-link-btn no-print" title="Open publication">
               <span>Open Link</span>
               <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                 <path d="M7 17 17 7M7 7h10v10"/>
               </svg>
             </a>`
          : `<button type="button" class="pub-link-btn no-print" data-open-project="${escapeHtml(pub.relatedProjectId)}" title="View related project summary">
               <span>View Project</span>
               <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                 <path d="M7 17 17 7M7 7h10v10"/>
               </svg>
             </button>`;
        return `
          <div class="pub-item ${dimClass}">
            <span class="pub-title">${highlightText(pub.title)}</span>
            ${actionHtml}
          </div>
        `;
      })
      .join("");

    dom.publicationsContent.querySelectorAll("[data-open-project]").forEach((btn) => {
      btn.addEventListener("click", () => openProjectModal(btn.dataset.openProject));
    });

    return matchCount;
  }

  function renderProjects() {
    const filtering = hasActiveFilter();
    let matchCount = 0;

    dom.projectsContent.innerHTML = data.projects
      .map((proj) => {
        const searchable = `${proj.title} ${proj.techRaw} ${proj.description}`;
        const { matchesAll } = textMatchesFilters(searchable);
        if (matchesAll) matchCount++;

        const stateClass = filtering ? (matchesAll ? "is-match" : "is-dimmed") : "";

        return `
          <article class="project-card ${stateClass}" tabindex="0" role="button" data-project-id="${escapeHtml(proj.id)}" aria-label="View details for ${escapeHtml(proj.title)}">
            <div class="project-top">
              <h3 class="project-title">${highlightText(proj.title)}</h3>
              <span class="project-inspect no-print">Details &rarr;</span>
            </div>
            <div class="project-tech-list">
              ${proj.techStack
                .map((tech) => {
                  const matchedSkill = findMatchingSkillForTech(tech);
                  const isActive =
                    (matchedSkill && state.activeSkill === matchedSkill) ||
                    (!matchedSkill && state.searchQuery.trim().toLowerCase() === tech.toLowerCase());
                  return `<button type="button" class="tech-chip ${isActive ? "active" : ""}" data-tech="${escapeHtml(tech)}" title="Filter by ${escapeHtml(tech)}">${highlightText(tech)}</button>`;
                })
                .join("")}
            </div>
            <p class="project-desc">${highlightText(proj.description)}</p>
          </article>
        `;
      })
      .join("");

    dom.projectsContent.querySelectorAll("[data-tech]").forEach((chip) => {
      chip.addEventListener("click", (e) => {
        e.stopPropagation();
        applyTechFilter(chip.dataset.tech);
      });
    });

    dom.projectsContent.querySelectorAll(".project-card").forEach((card) => {
      const open = () => openProjectModal(card.dataset.projectId);
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });

    return matchCount;
  }

  function renderSkills() {
    dom.skillsContent.innerHTML = `
      <div class="skills-grid">
        ${data.skills
          .map((skill) => {
            const isActive = state.activeSkill === skill;
            return `
              <button
                type="button"
                class="skill-pill ${isActive ? "active" : ""}"
                data-skill="${escapeHtml(skill)}"
                aria-pressed="${isActive}"
              >
                ${highlightText(skill)}
              </button>
            `;
          })
          .join("")}
      </div>
    `;

    dom.skillsContent.querySelectorAll(".skill-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        const selected = pill.dataset.skill;
        state.activeSkill = state.activeSkill === selected ? null : selected;
        renderAllDynamic();
      });
    });
  }

  function renderEducation() {
    const filtering = hasActiveFilter();
    dom.educationContent.innerHTML = data.education
      .map((edu) => {
        const text = `${edu.degree} ${edu.institution} ${edu.period} ${edu.location} ${edu.score}`;
        const { matchesAll } = textMatchesFilters(text);
        const dimClass = filtering && !matchesAll ? "is-dimmed" : "";
        return `
          <div class="edu-item ${dimClass}">
            <h3 class="edu-degree">
              ${highlightText(edu.degree)}${edu.institution ? `, <span class="edu-institution">${highlightText(edu.institution)}</span>` : ""}
            </h3>
            <div class="edu-meta">
              ${highlightText(edu.period)} | ${highlightText(edu.location)} | ${highlightText(edu.score)}
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderCertificates() {
    const filtering = hasActiveFilter();
    let matchCount = 0;

    dom.certificatesContent.innerHTML = `
      <ul class="cert-list">
        ${data.certificates
          .map((cert) => {
            const { matchesAll } = textMatchesFilters(cert);
            if (matchesAll) matchCount++;
            const stateClass = filtering ? (matchesAll ? "is-match" : "is-dimmed") : "";
            return `
              <li class="cert-item ${stateClass}">
                <span class="cert-dot" aria-hidden="true"></span>
                <span>${highlightText(cert)}</span>
              </li>
            `;
          })
          .join("")}
      </ul>
    `;

    return matchCount;
  }

  function renderInterests() {
    const filtering = hasActiveFilter();
    dom.interestsContent.innerHTML = `
      <div class="interests-list">
        ${data.interests
          .map((interest) => {
            const { matchesAll } = textMatchesFilters(interest);
            const dimClass = filtering && !matchesAll ? "is-dimmed" : "";
            return `<span class="interest-tag ${dimClass}">${highlightText(interest)}</span>`;
          })
          .join("")}
      </div>
    `;
  }

  function renderTimeline() {
    const filtering = hasActiveFilter();
    const items = [
      ...data.experience.map((exp) => ({
        kind: "Experience",
        period: exp.period,
        title: `${exp.company} — ${exp.role}`,
        sub: exp.location,
        engagements: exp.engagements
      })),
      ...data.education.map((edu) => ({
        kind: "Education",
        period: edu.period,
        title: edu.institution ? `${edu.degree}, ${edu.institution}` : edu.degree,
        sub: `${edu.location} | ${edu.score}`,
        engagements: null
      }))
    ];

    dom.timelineContainer.innerHTML = items
      .map((item) => {
        const isEdu = item.kind === "Education";
        const baseText = `${item.title} ${item.sub} ${item.period}`;
        let nodeMatches = false;

        const body = item.engagements
          ? item.engagements
              .map((eng) => {
                const engText = `${baseText} ${eng.client} ${eng.title} ${eng.bullets.join(" ")}`;
                const { matchesAll } = textMatchesFilters(engText);
                if (matchesAll) nodeMatches = true;
                const dimClass = filtering && !matchesAll ? "is-dimmed" : "";
                return `
                  <div class="engagement-block ${dimClass}">
                    <h4 class="engagement-title">${highlightText(eng.client)} | ${highlightText(eng.title)}</h4>
                    <ul class="bullet-list">
                      ${eng.bullets.map((b) => `<li>${highlightText(b)}</li>`).join("")}
                    </ul>
                  </div>
                `;
              })
              .join("")
          : "";

        if (!item.engagements) {
          nodeMatches = textMatchesFilters(baseText).matchesAll;
        }

        const nodeClass = filtering ? (nodeMatches ? "is-match" : "is-dimmed") : "";

        return `
          <article class="timeline-node ${isEdu ? "timeline-edu" : ""} ${nodeClass}">
            <div class="timeline-badge-row">
              <span class="timeline-type-badge">${escapeHtml(item.kind)}</span>
              <span class="timeline-period">${highlightText(item.period)}</span>
            </div>
            <h3 class="timeline-title">${highlightText(item.title)}</h3>
            <p class="timeline-sub">${highlightText(item.sub)}</p>
            ${body}
          </article>
        `;
      })
      .join("");
  }

  function updateFilterBanner(expMatches, projMatches, certMatches) {
    if (!hasActiveFilter()) {
      dom.filterBanner.classList.add("hidden");
      return;
    }

    const parts = [];
    if (state.activeSkill) parts.push(`Skill: "${state.activeSkill}"`);
    if (state.searchQuery.trim()) parts.push(`Search: "${state.searchQuery.trim()}"`);

    const totalMatches = expMatches + projMatches + certMatches;
    const detail =
      totalMatches > 0
        ? `${expMatches} role(s), ${projMatches} project(s), ${certMatches} certificate(s) matched`
        : "No direct matches in Experience, Projects, or Certificates";

    dom.filterSummaryText.textContent = `Filtered by ${parts.join(" + ")} — ${detail}`;
    dom.jumpMatchBtn.classList.toggle("hidden", totalMatches === 0);
    dom.filterBanner.classList.remove("hidden");
  }

  function renderAllDynamic() {
    renderProfile();
    const expMatches = renderExperience();
    renderPublications();
    const projMatches = renderProjects();
    renderSkills();
    renderEducation();
    const certMatches = renderCertificates();
    renderInterests();
    renderTimeline();
    updateFilterBanner(expMatches, projMatches, certMatches);
    syncUrlState();
  }

  /* ========================================================================
     Modal & Controls
     ======================================================================== */
  function openProjectModal(projectId) {
    const proj = data.projects.find((p) => p.id === projectId);
    if (!proj) return;

    const matchingSkills = data.skills.filter((skill) => {
      const pattern = SKILL_PATTERNS[skill];
      return pattern && (pattern.test(proj.techRaw) || pattern.test(proj.description));
    });

    dom.modalTitle.textContent = proj.title;
    dom.modalBody.innerHTML = `
      <p>${escapeHtml(proj.description)}</p>
      <div class="modal-tech-heading">Technologies Listed</div>
      <div class="project-tech-list">
        ${proj.techStack.map((t) => `<button type="button" class="tech-chip" data-modal-tech="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join("")}
      </div>
      ${
        matchingSkills.length
          ? `<div class="modal-tech-heading">Matched Core Skills</div>
             <div class="project-tech-list">
               ${matchingSkills.map((s) => `<button type="button" class="tech-chip" data-modal-tech="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join("")}
             </div>`
          : ""
      }
    `;
    dom.modalBody.querySelectorAll("[data-modal-tech]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeProjectModal();
        applyTechFilter(btn.dataset.modalTech);
      });
    });
    dom.projectModal.classList.remove("hidden");
    dom.closeModalBtn.focus();
  }

  function closeProjectModal() {
    dom.projectModal.classList.add("hidden");
  }

  function syncToggleAllButton() {
    const allCollapsed = data.experience.every((c) => state.collapsedCompanies.has(c.id));
    state.allCollapsed = allCollapsed;
    dom.toggleAllExpBtn.textContent = allCollapsed ? "Expand All" : "Collapse All";
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    dom.viewBtns.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === mode);
    });
    if (mode === "timeline") {
      dom.resumeGrid.classList.add("hidden");
      dom.timelineView.classList.remove("hidden");
    } else {
      dom.timelineView.classList.add("hidden");
      dom.resumeGrid.classList.remove("hidden");
    }
    syncUrlState();
  }

  function initFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const skillParam = params.get("skill");
      const queryParam = params.get("q");
      const viewParam = params.get("view");

      if (skillParam) {
        const matched = findMatchingSkillForTech(skillParam);
        if (matched) state.activeSkill = matched;
      }
      if (queryParam) {
        state.searchQuery = queryParam;
        dom.searchInput.value = queryParam;
        dom.clearSearchBtn.classList.remove("hidden");
      }
      if (viewParam === "timeline") {
        state.viewMode = "timeline";
        dom.viewBtns.forEach((btn) => {
          btn.classList.toggle("active", btn.dataset.view === "timeline");
        });
        dom.resumeGrid.classList.add("hidden");
        dom.timelineView.classList.remove("hidden");
      }
    } catch {
      // Ignore URL parse errors
    }
  }

  function initTheme() {
    const saved = localStorage.getItem("resume-theme");
    if (saved === "dark" || saved === "light") {
      document.documentElement.setAttribute("data-theme", saved);
    }
  }

  function bindEvents() {
    dom.searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      dom.clearSearchBtn.classList.toggle("hidden", !state.searchQuery);
      renderAllDynamic();
    });

    dom.clearSearchBtn.addEventListener("click", () => {
      state.searchQuery = "";
      dom.searchInput.value = "";
      dom.clearSearchBtn.classList.add("hidden");
      renderAllDynamic();
      dom.searchInput.focus();
    });

    dom.jumpMatchBtn.addEventListener("click", () => {
      const container = state.viewMode === "timeline" ? dom.timelineView : dom.resumeGrid;
      const firstMatch = container.querySelector(".is-match");
      if (firstMatch) {
        firstMatch.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });

    dom.shareFilterBtn.addEventListener("click", () => {
      copyToClipboard(window.location.href, "Shareable link");
    });

    dom.resetFiltersBtn.addEventListener("click", () => {
      state.activeSkill = null;
      state.searchQuery = "";
      dom.searchInput.value = "";
      dom.clearSearchBtn.classList.add("hidden");
      renderAllDynamic();
    });

    dom.toggleAllExpBtn.addEventListener("click", () => {
      if (state.allCollapsed) {
        state.collapsedCompanies.clear();
      } else {
        data.experience.forEach((c) => state.collapsedCompanies.add(c.id));
      }
      syncToggleAllButton();
      renderExperience();
    });

    dom.viewBtns.forEach((btn) => {
      btn.addEventListener("click", () => setViewMode(btn.dataset.view));
    });

    dom.navPills.forEach((pill) => {
      pill.addEventListener("click", () => {
        if (state.viewMode !== "resume") {
          setViewMode("resume");
        }
        dom.navPills.forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
      });
    });

    dom.themeToggle.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("resume-theme", next);
    });

    dom.printBtn.addEventListener("click", () => {
      if (state.viewMode !== "resume") {
        setViewMode("resume");
      }
      window.print();
    });

    dom.closeModalBtn.addEventListener("click", closeProjectModal);
    dom.projectModal.addEventListener("click", (e) => {
      if (e.target === dom.projectModal) closeProjectModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== dom.searchInput) {
        e.preventDefault();
        dom.searchInput.focus();
      } else if (e.key === "Escape") {
        if (!dom.projectModal.classList.contains("hidden")) {
          closeProjectModal();
        } else if (state.searchQuery) {
          state.searchQuery = "";
          dom.searchInput.value = "";
          dom.clearSearchBtn.classList.add("hidden");
          renderAllDynamic();
        }
      }
    });

    // Update active nav pill on scroll
    const sections = document.querySelectorAll("[data-section-block]");
    if ("IntersectionObserver" in window && sections.length) {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              const id = entry.target.getAttribute("data-section-block");
              dom.navPills.forEach((p) => {
                p.classList.toggle("active", p.dataset.section === id);
              });
            }
          });
        },
        { rootMargin: "-20% 0px -65% 0px" }
      );
      sections.forEach((sec) => observer.observe(sec));
    }
  }

  /* ========================================================================
     Init
     ======================================================================== */
  initTheme();
  initFromUrl();
  renderHeader();
  renderAllDynamic();
  bindEvents();
})();
