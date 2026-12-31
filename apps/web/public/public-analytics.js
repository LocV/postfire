(function () {
  // Public pages only: count page views with Google Analytics 4. No custom events or user IDs.
  var path = window.location.pathname;
  if (!/^\/(|index\.html|learn\/?|learn\/index\.html)$/.test(path)) return;

  var id = "G-ZQW61NG0T9";
  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }

  var referrer = "";
  try {
    if (document.referrer) {
      var ref = new URL(document.referrer);
      if (ref.protocol === "http:" || ref.protocol === "https:") referrer = ref.origin + ref.pathname;
    }
  } catch (e) {
    referrer = "";
  }

  // The current Google tag sends the browser's URL for the automatic page view,
  // even when page_location is set. Remove any query string before loading it,
  // keeping the hash so section links such as #privacy still work.
  if (window.location.search) {
    try {
      window.history.replaceState(window.history.state, "", path + window.location.hash);
    } catch (e) {
      return; // Don't load analytics if the URL cannot be cleaned.
    }
    if (window.location.search) return;
  }

  // The current Google tag honors these privacy settings when they are set globally.
  gtag("set", {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  gtag("js", new Date());
  gtag("config", id, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: window.location.origin + path,
    page_referrer: referrer,
  });

  var script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=G-ZQW61NG0T9";
  document.head.appendChild(script);
})();
