// Per-URL social meta without one HTML file per profile/post: the shell reads
// the URL and fills the tags. Crawlers that do not run JS keep the generic
// preview; the app itself renders the real page. External file (no inline JS)
// so a strict CSP can be applied without 'unsafe-inline'.
(function () {
  try {
    // The server already injected a specific preview (Vercel function):
    // keep it. Only the default static title needs the client fallback.
    var existingOg = document.head.querySelector('meta[property="og:title"]');
    if (
      existingOg &&
      existingOg.getAttribute("content") !== "Global - Social network"
    ) {
      return;
    }
    var path = decodeURIComponent(location.pathname || "/");
    var base =
      "https://wouaff-default-rtdb.europe-west1.firebasedatabase.app";
    var SITE = "https://glo-bal.vercel.app";
    var set = function (attr, key, value) {
      if (!value) return;
      var el = document.head.querySelector(
        "meta[" + attr + '="' + key + '"]'
      );
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute("content", value);
    };
    var json = function (url) {
      return fetch(url)
        .then(function (r) {
          return r.ok ? r.json() : null;
        })
        .catch(function () {
          return null;
        });
    };
    var apply = function (title, desc, image) {
      if (title) document.title = title + " · Global";
      set("name", "description", desc);
      set("property", "og:title", title);
      set("property", "og:description", desc);
      set("property", "og:url", SITE + location.pathname);
      set("name", "twitter:title", title);
      set("name", "twitter:description", desc);
      if (image) {
        set("property", "og:image", image);
        set("name", "twitter:image", image);
      }
    };

    if (path.indexOf("/@") === 0) {
      var name = path.slice(2).split("/")[0].toLowerCase();
      var key = "@" + name.replace(/\./g, "%2E");
      json(base + "/wouaffIds/" + encodeURIComponent(key) + ".json").then(
        function (uid) {
          if (!uid) return;
          json(base + "/profils/" + encodeURIComponent(uid) + ".json").then(
            function (p) {
              if (!p || !p.pseudo) return;
              var img = /^https:\/\//i.test(p.avatarUrl || "")
                ? p.avatarUrl
                : SITE + "/assets/images/logo.png";
              apply(
                "@" + p.pseudo,
                String(p.bio || "Profil de @" + p.pseudo + " sur Global.").slice(0, 160),
                img
              );
            }
          );
        }
      );
    } else if (path.indexOf("/p/") === 0) {
      var id = path.slice(3).split("/")[0];
      json(base + "/postit/posts/" + encodeURIComponent(id) + ".json").then(
        function (post) {
          if (!post) return;
          var text = String(post.content || "")
            .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
            .replace(/https?:\/\/\S+/g, " ")
            .replace(/[#*_`>~]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
          apply(
            text ? text.slice(0, 60) : "Post de @" + (post.posterPseudo || "Global"),
            (text || "Publication sur Global.").slice(0, 160),
            SITE + "/assets/images/logo.png"
          );
        }
      );
    }
  } catch (e) {
    // Ignore optional meta errors.
  }
})();
