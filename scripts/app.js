/* ==========================================================================
   Application controller & safe DOM renderer.
   All DOM writes use createElement / textContent / replaceChildren (no innerHTML).
   All URLs are validated against an explicit protocol allow-list.
   ========================================================================== */
(function () {
  'use strict';

  var ALLOWED_THEMES = Object.create(null);
  ALLOWED_THEMES.dark = true;
  ALLOWED_THEMES.light = true;

  var recalibrateNavCb = null;

  function safeUrl(raw) {
    if (typeof raw !== 'string') return null;
    var s = raw.trim();
    if (!s) return null;
    try {
      var u = new URL(s, window.location.href);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch (_) {
      return null;
    }
    return null;
  }

  // Strictly for <img src> sinks (browsers disable script execution & external fetches inside <img>).
  // Never pass safeImageUrl output to <a href>, <object>, <iframe>, or window.open.
  function safeImageUrl(raw) {
    if (typeof raw !== 'string') return null;
    var s = raw.trim();
    if (!s) return null;
    if (/^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
    return safeUrl(s);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function makeExternalLink(href, className, text) {
    var clean = safeUrl(href);
    var a = el(clean ? 'a' : 'span', className, text);
    if (clean) {
      a.setAttribute('href', clean);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }
    return a;
  }

  function makeExtArrow() {
    var arr = el('span', 'pub-ext', '↗');
    arr.setAttribute('aria-hidden', 'true');
    return arr;
  }

  function recalibrateAll() {
    if (window.JourneyStage) window.JourneyStage.recalibrate();
    if (recalibrateNavCb) recalibrateNavCb();
  }

  function loadJson(path, embeddedId) {
    var embedded = document.getElementById(embeddedId);
    if (embedded && embedded.textContent) {
      try {
        return Promise.resolve(JSON.parse(embedded.textContent));
      } catch (_) {
        return Promise.resolve(null);
      }
    }
    return window.fetch(path, { credentials: 'same-origin' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .catch(function () {
        return null;
      });
  }

  function renderLoadError(hostId) {
    var host = document.getElementById(hostId);
    if (!host) return;
    var msg = window.location.protocol === 'file:'
      ? 'Unable to load local data directly from file://. Serve this folder over http://127.0.0.1 or open the standalone preview.'
      : 'Unable to load this section right now. Please refresh to try again.';
    host.replaceChildren(el('p', 'load-notice mono', msg));
  }

  /* ---- Theme toggle ---- */
  function initThemeToggle() {
    var root = document.documentElement;
    var btn = document.getElementById('theme-toggle');
    var knob = document.getElementById('theme-knob');
    var metaColor = document.querySelector('meta[name="theme-color"]');

    var current = root.getAttribute('data-theme');
    if (!ALLOWED_THEMES[current]) current = 'dark';

    function apply(mode, persist) {
      var next = ALLOWED_THEMES[mode] ? mode : 'dark';
      var switched = persist && next !== current;
      current = next;
      if (switched) root.classList.add('is-theme-switching');
      root.setAttribute('data-theme', next);
      if (btn) btn.setAttribute('aria-pressed', String(next === 'light'));
      if (knob) knob.textContent = next === 'light' ? '☀\uFE0E' : '☾\uFE0E';
      if (metaColor) metaColor.setAttribute('content', next === 'light' ? '#f4f1ea' : '#040b1f');
      if (persist) {
        try { window.localStorage.setItem('ak-theme', next); } catch (_) { /* ignore storage restrictions */ }
      }
      document.dispatchEvent(new CustomEvent('ak:themechange', { detail: { mode: next } }));
      if (switched) {
        void root.offsetWidth;
        window.requestAnimationFrame(function () {
          root.classList.remove('is-theme-switching');
        });
      }
    }

    apply(current, false);
    if (btn) {
      btn.addEventListener('click', function () {
        apply(current === 'dark' ? 'light' : 'dark', true);
      });
    }
  }

  /* ---- Portrait fallback ---- */
  function mountMarks() {
    var portraitImg = document.getElementById('portrait-img');
    var portraitFrame = document.getElementById('portrait-frame');
    if (!portraitImg || !portraitFrame) return;
    function showFallback() {
      portraitFrame.replaceChildren(el('div', 'portrait-fallback', 'AKS'));
    }
    portraitImg.addEventListener('error', showFallback);
    if (portraitImg.complete && portraitImg.naturalWidth === 0) {
      showFallback();
    }
  }

  /* ---- Render Profile / About / Toolkit / Experience / Contact ---- */
  function renderProfile(profile) {
    if (!profile) {
      renderLoadError('about-copy');
      return;
    }

    var eyebrow = document.getElementById('hero-eyebrow');
    var name = document.getElementById('hero-name');
    var tagline = document.getElementById('hero-tagline');
    if (eyebrow) {
      var accents = ['cyan', 'magenta', 'gold'];
      var parts = String(profile.eyebrow || '').trim().split(/\s*·\s*/).filter(Boolean);
      if (parts.length === 0) {
        eyebrow.hidden = true;
      } else {
        eyebrow.hidden = false;
        var eFrag = document.createDocumentFragment();
        parts.forEach(function (part, idx) {
          if (idx > 0) {
            var sep = el('span', 'eyebrow-sep', ' · ');
            sep.setAttribute('aria-hidden', 'true');
            eFrag.appendChild(sep);
          }
          eFrag.appendChild(el('span', 'eyebrow-item--' + accents[idx % accents.length], part));
        });
        eyebrow.replaceChildren(eFrag);
      }
    }
    if (name && profile.name) name.textContent = profile.name;
    if (tagline) tagline.textContent = profile.tagline || '';

    var bioHost = document.getElementById('about-copy');
    if (bioHost && Array.isArray(profile.bio)) {
      var frag = document.createDocumentFragment();
      profile.bio.forEach(function (segments) {
        if (!Array.isArray(segments)) return;
        var p = el('p');
        segments.forEach(function (seg) {
          if (!seg || typeof seg !== 'object') return;
          if (seg.strong) p.appendChild(el('strong', '', seg.text || ''));
          else p.appendChild(document.createTextNode(seg.text || ''));
        });
        frag.appendChild(p);
      });
      bioHost.replaceChildren(frag);
    }

    var tkHost = document.getElementById('toolkit-items');
    if (tkHost && Array.isArray(profile.toolkit)) {
      var tkFrag = document.createDocumentFragment();
      profile.toolkit.forEach(function (item) {
        if (!item) return;
        var li = el('li');
        var iconUrl = safeImageUrl(item.icon);
        if (iconUrl) {
          var ic = el('img', 'toolkit-icon');
          ic.setAttribute('alt', '');
          ic.setAttribute('width', '14');
          ic.setAttribute('height', '14');
          ic.setAttribute('aria-hidden', 'true');
          ic.addEventListener('error', function () { ic.remove(); });
          ic.setAttribute('src', iconUrl);
          li.appendChild(ic);
        }
        li.appendChild(el('span', '', item.name || ''));
        tkFrag.appendChild(li);
      });
      tkHost.replaceChildren(tkFrag);
    }

    renderRoles('experience-list', profile.experience);

    // Contact
    var lead = document.getElementById('contact-lead');
    var linksHost = document.getElementById('contact-links');
    if (profile.contact) {
      if (lead) lead.textContent = profile.contact.lead || '';
      if (linksHost && Array.isArray(profile.contact.links)) {
        var cFrag = document.createDocumentFragment();
        profile.contact.links.forEach(function (item) {
          if (!item) return;
          var cls = 'contact-link' + (item.primary ? ' contact-link--primary' : '');
          var a = null;
          if (item.type === 'email') {
            if (Array.isArray(profile.contact.emailParts) && profile.contact.emailParts.length === 2) {
              var localPart = String(profile.contact.emailParts[0] || '');
              var domainPart = String(profile.contact.emailParts[1] || '');
              if (/^[A-Za-z0-9._+-]+$/.test(localPart) && /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/.test(domainPart)) {
                a = el('a', cls);
                // Assemble mailto without exposing raw email address in the visible UI label
                a.setAttribute('href', 'mailto:' + encodeURIComponent(localPart) + '@' + domainPart);
                a.setAttribute('aria-label', 'Send an email');
              }
            }
          } else if (safeUrl(item.url)) {
            a = makeExternalLink(item.url, cls);
          }
          if (!a) return;
          if (window.SitePlates) {
            a.appendChild(window.SitePlates.createSocialIcon(item.icon));
          }
          a.appendChild(el('span', '', item.label));
          cFrag.appendChild(a);
        });
        linksHost.replaceChildren(cFrag);
      }
    }

    var footer = document.getElementById('footer-copy');
    if (footer) {
      var authorName = profile.name || 'André Kütahya Shamsabadi';
      var dateStr;
      try {
        dateStr = new Intl.DateTimeFormat('en-GB', {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        }).format(new Date());
      } catch (_) {
        dateStr = String(new Date().getFullYear());
      }
      footer.textContent = '© ' + authorName + ' · ' + dateStr;
    }
  }

  function renderRoles(hostId, items) {
    var host = document.getElementById(hostId);
    if (!host || !Array.isArray(items)) return;

    var frag = document.createDocumentFragment();
    items.forEach(function (org) {
      if (!org) return;
      var row = el('div', 'role-item');

      var allowedChip = /^org-chip--[a-z0-9-]+$/.test(org.chipClass || '') ? ' ' + org.chipClass : '';
      var chip = el('span', 'org-chip' + allowedChip);
      var logoUrl = safeImageUrl(org.logo);
      if (logoUrl) {
        var img = el('img');
        img.setAttribute('alt', (org.organisation || '') + ' logo');
        img.setAttribute('width', '46');
        img.setAttribute('height', '46');
        img.setAttribute('loading', 'lazy');
        img.setAttribute('decoding', 'async');
        img.addEventListener('error', function () {
          chip.classList.add('is-fallback');
        });
        img.setAttribute('src', logoUrl);
        chip.appendChild(img);
      } else {
        chip.classList.add('is-fallback');
      }
      var fb = el('span', 'org-chip-fallback', org.fallback || '');
      fb.setAttribute('aria-hidden', 'true');
      chip.appendChild(fb);
      row.appendChild(chip);

      var main = el('div', 'role-main');
      var head = el('div', 'role-org-head');
      head.appendChild(el('h3', 'role-org', org.organisation));
      main.appendChild(head);

      var positions = Array.isArray(org.positions) ? org.positions : [];
      var ul = el('ul', 'role-positions' + (positions.length > 1 ? ' role-positions--multi' : ''));
      positions.forEach(function (pos) {
        if (!pos) return;
        var li = el('li', 'role-position');
        li.appendChild(el('span', 'role-title-text', pos.title));
        if (pos.group) {
          var sep = el('span', 'role-sep', '·');
          sep.setAttribute('aria-hidden', 'true');
          li.appendChild(sep);
          li.appendChild(el('span', 'role-group-text', pos.group));
        }
        ul.appendChild(li);
      });
      main.appendChild(ul);
      row.appendChild(main);
      frag.appendChild(row);
    });
    host.replaceChildren(frag);
  }

  /* ---- Format concise author list highlighting A. Shamsabadi ---- */
  function appendAuthors(container, authors, maxShown) {
    if (!Array.isArray(authors) || authors.length === 0) return;
    var selfIdx = -1;
    for (var i = 0; i < authors.length; i++) {
      if (authors[i] && authors[i].self) { selfIdx = i; break; }
    }

    function pushName(a) {
      if (!a) return;
      if (a.self) container.appendChild(el('span', 'author-self', a.name));
      else container.appendChild(document.createTextNode(a.name || ''));
    }

    if (authors.length <= Math.max(maxShown || 0, 3)) {
      authors.forEach(function (a, idx) {
        if (idx > 0) container.appendChild(document.createTextNode(idx === authors.length - 1 ? ' & ' : ', '));
        pushName(a);
      });
      return;
    }

    // Long author list: first 2, ellipsis, self (if not already shown), ellipsis, senior last author
    var shown = [0, 1];
    if (selfIdx > 1 && selfIdx < authors.length - 1) shown.push(selfIdx);
    shown.push(authors.length - 1);

    for (var s = 0; s < shown.length; s++) {
      var cur = shown[s];
      var prev = s > 0 ? shown[s - 1] : -1;
      if (s > 0) {
        container.appendChild(document.createTextNode(cur - prev > 1 ? ', …, ' : ', '));
      }
      pushName(authors[cur]);
    }
  }

  function findProfileLink(profile, icon, fallback) {
    var links = profile && profile.contact && Array.isArray(profile.contact.links) ? profile.contact.links : [];
    for (var i = 0; i < links.length; i++) {
      if (links[i] && links[i].icon === icon && safeUrl(links[i].url)) return links[i].url;
    }
    return fallback;
  }

  /* ---- Render Publications (4 featured + Google Scholar link) ---- */
  function renderPublications(pubs, profile) {
    if (!Array.isArray(pubs)) {
      renderLoadError('featured-pubs');
      return;
    }

    var featHost = document.getElementById('featured-pubs');
    var featured = pubs
      .filter(function (p) { return p && p.featured; })
      .sort(function (a, b) {
        var ao = typeof a.featuredOrder === 'number' ? a.featuredOrder : 99;
        var bo = typeof b.featuredOrder === 'number' ? b.featuredOrder : 99;
        return ao - bo;
      });

    if (featHost) {
      var fFrag = document.createDocumentFragment();
      featured.forEach(function (pub) {
        var card = makeExternalLink(pub.url, 'pub-card');
        var fig = el('figure', 'pub-plate');
        var imgUrl = safeImageUrl(pub.image);
        if (imgUrl) {
          fig.classList.add('pub-plate--photo');
          var img = el('img');
          img.setAttribute('alt', pub.imageAlt || ('Figure from ' + pub.title));
          img.setAttribute('loading', 'lazy');
          img.setAttribute('decoding', 'async');
          img.addEventListener('error', function () {
            fig.classList.remove('pub-plate--photo');
            if (pub.plate === 'nanozyme') fig.classList.add('pub-plate--awaiting');
            if (window.SitePlates) {
              fig.replaceChildren(window.SitePlates.createPaperPlate(pub.plate));
            }
          });
          img.setAttribute('src', imgUrl);
          fig.appendChild(img);
        } else if (window.SitePlates) {
          fig.classList.add('pub-plate--awaiting');
          fig.appendChild(window.SitePlates.createPaperPlate(pub.plate));
          fig.appendChild(el('span', 'pub-plate-note', (pub.abbr || '') + ' · ' + (pub.year || '')));
        }
        card.appendChild(fig);

        var body = el('div', 'pub-body');
        var h3 = el('h3', 'pub-title');
        h3.appendChild(document.createTextNode(pub.title));
        if (safeUrl(pub.url)) h3.appendChild(makeExtArrow());
        body.appendChild(h3);

        var meta = el('p', 'pub-meta mono');
        appendAuthors(meta, pub.authors, 6);
        meta.appendChild(document.createTextNode(' · '));
        meta.appendChild(el('span', 'venue-name', pub.venue));
        if (pub.year) meta.appendChild(document.createTextNode(', ' + pub.year));
        body.appendChild(meta);

        if (pub.summary) {
          body.appendChild(el('p', 'pub-summary', pub.summary));
        }
        card.appendChild(body);
        fFrag.appendChild(card);
      });
      featHost.replaceChildren(fFrag);
    }

    // Footnote link derived from profile.json when available
    var foot = document.getElementById('pub-footnote');
    if (foot) {
      var scholarUrl = findProfileLink(profile, 'scholar', 'https://scholar.google.com/citations?user=LZmZFtMAAAAJ');
      foot.replaceChildren(
        document.createTextNode('Complete list of ' + pubs.length + ' papers available on '),
        makeExternalLink(scholarUrl, '', 'Google Scholar'),
        document.createTextNode('.')
      );
    }
  }

  /* ---- Render Projects ---- */
  function renderProjects(projects) {
    if (!Array.isArray(projects)) {
      renderLoadError('tools-grid');
      return;
    }
    var host = document.getElementById('tools-grid');
    if (!host) return;

    var frag = document.createDocumentFragment();
    projects.forEach(function (proj) {
      if (!proj) return;
      var card = el('article', 'tool-card');
      var liveUrl = safeUrl(proj.liveUrl);
      var repoUrl = safeUrl(proj.repoUrl);

      var preview = liveUrl ? makeExternalLink(liveUrl, 'tool-preview tool-preview--link') : el('div', 'tool-preview');
      var projImgUrl = safeImageUrl(proj.image);
      if (projImgUrl) {
        var pImg = el('img');
        pImg.setAttribute('alt', proj.imageAlt || ('Screenshot of ' + proj.title));
        pImg.setAttribute('width', '800');
        pImg.setAttribute('height', '500');
        pImg.setAttribute('loading', 'lazy');
        pImg.setAttribute('decoding', 'async');
        pImg.addEventListener('error', function () {
          if (window.SitePlates) preview.replaceChildren(window.SitePlates.createToolPlate(proj.plate));
        });
        pImg.setAttribute('src', projImgUrl);
        preview.appendChild(pImg);
      } else if (window.SitePlates) {
        preview.appendChild(window.SitePlates.createToolPlate(proj.plate));
      }
      card.appendChild(preview);

      if (proj.version) {
        var kicker = el('div', 'tool-kicker mono');
        kicker.appendChild(el('span', 'tool-version', proj.version));
        card.appendChild(kicker);
      }

      card.appendChild(el('h3', 'tool-title', proj.title));
      card.appendChild(el('p', 'tool-desc', proj.description));

      var tags = el('ul', 'tool-tags mono');
      (proj.tags || []).forEach(function (t) {
        tags.appendChild(el('li', '', t));
      });
      card.appendChild(tags);

      var links = el('div', 'tool-links');
      if (liveUrl) {
        var launch = makeExternalLink(liveUrl, 'tool-link mono', 'Launch app');
        launch.appendChild(makeExtArrow());
        launch.setAttribute('aria-label', 'Launch ' + proj.title + ' (opens in new tab)');
        links.appendChild(launch);
      }
      if (repoUrl) {
        var src = makeExternalLink(repoUrl, 'tool-link tool-link--muted mono', 'Source');
        src.appendChild(makeExtArrow());
        src.setAttribute('aria-label', 'View source code for ' + proj.title + ' (opens in new tab)');
        links.appendChild(src);
      }
      if (links.childElementCount > 0) card.appendChild(links);

      frag.appendChild(card);
    });
    host.replaceChildren(frag);
  }

  /* ---- Scroll-spy, nav overflow mask & header rail sync ---- */
  function initScrollSync() {
    var railFill = document.getElementById('scroll-rail-fill');
    var nav = document.getElementById('primary-nav');
    var navLinks = Array.prototype.slice.call(document.querySelectorAll('.primary-nav a[data-nav]'));
    var sections = ['about', 'experience', 'publications', 'projects', 'contact']
      .map(function (id) { return document.getElementById(id); })
      .filter(Boolean);

    var lastRail = '';
    var lastActiveId = '';
    var scrollRaf = 0;

    function setRail(progress) {
      if (!railFill) return;
      var val = 'scaleX(' + Math.max(0, Math.min(1, progress)).toFixed(4) + ')';
      if (val !== lastRail) {
        lastRail = val;
        railFill.style.transform = val;
      }
    }

    function updateNavOverflow() {
      if (!nav) return;
      var maxScroll = nav.scrollWidth - nav.clientWidth;
      nav.classList.toggle('is-overflow-left', maxScroll > 2 && nav.scrollLeft > 2);
      nav.classList.toggle('is-overflow-right', maxScroll > 2 && nav.scrollLeft < maxScroll - 2);
    }

    function revealActiveNavLink(link) {
      if (!nav || !link || nav.scrollWidth <= nav.clientWidth + 2) return;
      var lLeft = link.offsetLeft - 24;
      var lRight = link.offsetLeft + link.offsetWidth + 24;
      if (lLeft < nav.scrollLeft) {
        nav.scrollLeft = Math.max(0, lLeft);
      } else if (lRight > nav.scrollLeft + nav.clientWidth) {
        nav.scrollLeft = lRight - nav.clientWidth;
      }
      updateNavOverflow();
    }

    if (window.JourneyStage) {
      window.JourneyStage.onUpdate(function (st) {
        setRail(st.progress);
      });
    }

    function updateNav() {
      var docH = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
      var sy = window.scrollY || 0;
      var vh = window.innerHeight;
      var cutoff = vh * 0.34;
      var activeId = sections.length > 0 ? sections[0].id : '';
      var atBottom = sy > 0 && docH > vh + 28 && (sy + vh >= docH - 28);

      if (atBottom && sections.length > 0) {
        activeId = sections[sections.length - 1].id;
      } else {
        for (var i = 0; i < sections.length; i++) {
          if (sections[i].getBoundingClientRect().top <= cutoff) activeId = sections[i].id;
        }
      }

      if (!window.JourneyStage) {
        setRail(docH > vh ? sy / (docH - vh) : 0);
      }

      if (activeId !== lastActiveId) {
        lastActiveId = activeId;
        var activeEl = null;
        navLinks.forEach(function (a) {
          if (a.getAttribute('data-nav') === activeId) {
            a.setAttribute('aria-current', 'location');
            activeEl = a;
          } else {
            a.removeAttribute('aria-current');
          }
        });
        revealActiveNavLink(activeEl);
      }
      updateNavOverflow();
    }

    recalibrateNavCb = updateNav;

    window.addEventListener('scroll', function () {
      if (scrollRaf) return;
      scrollRaf = window.requestAnimationFrame(function () {
        scrollRaf = 0;
        updateNav();
      });
    }, { passive: true });
    window.addEventListener('resize', updateNav, { passive: true });
    if (nav) nav.addEventListener('scroll', updateNavOverflow, { passive: true });
    updateNav();
  }

  /* ---- Bootstrap ---- */
  function init() {
    initThemeToggle();
    mountMarks();

    Promise.all([
      loadJson('./data/profile.json', 'data-profile'),
      loadJson('./data/publications.json', 'data-publications'),
      loadJson('./data/projects.json', 'data-projects'),
      loadJson('./data/protein.json', 'data-protein')
    ]).then(function (results) {
      var profile = results[0];
      try { renderProfile(profile); } catch (_) { renderLoadError('about-copy'); }
      try { renderPublications(results[1], profile); } catch (_) { renderLoadError('featured-pubs'); }
      try { renderProjects(results[2]); } catch (_) { renderLoadError('tools-grid'); }
      if (window.JourneyStage && results[3]) {
        try { window.JourneyStage.setProtein(results[3]); } catch (_) { /* keep ambient stage */ }
      }
      initScrollSync();
      if (window.JourneyStage) {
        // Snap once after initial content mounts so scrolled reloads never rewind from stage 4
        window.JourneyStage.snap();
      }
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(recalibrateAll).catch(function () {});
      }
      window.addEventListener('load', recalibrateAll, { once: true });
    }).catch(function () {
      initScrollSync();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
