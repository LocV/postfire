(function () {
  var DB_NAME = "firecrew-local-vault-v1";

  function setVisitor(returning) {
    if (returning) document.documentElement.setAttribute("data-visitor", "returning");
    else document.documentElement.removeAttribute("data-visitor");
  }

  function check() {
    try {
      if (!window.indexedDB || typeof indexedDB.databases !== "function") return;
      indexedDB.databases().then(function (dbs) {
        if (!dbs.some(function (d) { return d.name === DB_NAME; })) {
          setVisitor(false);
          return;
        }
        var req = indexedDB.open(DB_NAME);
        req.onerror = function () {};
        req.onupgradeneeded = function () {
          try { req.transaction.abort(); } catch (e) {}
        };
        req.onsuccess = function () {
          var db = req.result;
          db.onversionchange = function () { db.close(); };
          try {
            if (!db.objectStoreNames.contains("plans")) {
              db.close();
              setVisitor(false);
              return;
            }
            var tx = db.transaction("plans", "readonly");
            var countReq = tx.objectStore("plans").count(IDBKeyRange.only("primary"));
            countReq.onsuccess = function () { setVisitor(countReq.result > 0); };
            tx.oncomplete = function () { db.close(); };
            tx.onerror = function () { db.close(); };
          } catch (e) {
            db.close();
          }
        };
      }).catch(function () {});
    } catch (e) {}
  }

  check();
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) check();
  });

  // Desktop preview click-to-enlarge accessible lightbox
  function initLightbox() {
    var trigger = document.getElementById("preview-enlarge-btn");
    var backdrop = document.getElementById("preview-lightbox");
    var panel = document.getElementById("preview-lightbox-panel");
    var closeBtn = document.getElementById("preview-lightbox-close");
    var fullImg = document.getElementById("preview-lightbox-img");
    if (!trigger || !backdrop || !panel || !closeBtn || !fullImg) return;

    var lastFocus = null;

    function getDesktopSrc() {
      var dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      var mobile = window.matchMedia && window.matchMedia("(max-width: 760px)").matches;
      if (mobile) return dark ? "/preview-mobile-dark.webp" : "/preview-mobile-light.webp";
      return dark ? "/preview-desktop-dark.webp" : "/preview-desktop-light.webp";
    }

    function openLightbox() {
      lastFocus = document.activeElement;
      fullImg.src = getDesktopSrc();
      var mobile = fullImg.src.indexOf("/preview-mobile-") !== -1;
      fullImg.width = mobile ? 994 : 2392;
      fullImg.height = mobile ? 1027 : 1569;
      backdrop.hidden = false;
      document.body.style.overflow = "hidden";
      closeBtn.focus();
    }

    function closeLightbox() {
      backdrop.hidden = true;
      document.body.style.overflow = "";
      if (lastFocus && typeof lastFocus.focus === "function") {
        lastFocus.focus();
      }
    }

    trigger.addEventListener("click", openLightbox);
    closeBtn.addEventListener("click", closeLightbox);
    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) closeLightbox();
    });

    document.addEventListener("keydown", function (e) {
      if (backdrop.hidden) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeLightbox();
        return;
      }
      if (e.key === "Tab") {
        var focusable = panel.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
        if (focusable.length === 0) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initLightbox);
  } else {
    initLightbox();
  }
})();
