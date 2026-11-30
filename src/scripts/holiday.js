// Holiday decorations: the lights and the switch. HolidayBoot loads
// this from the head only between 20 November and 25 December, and has already
// set html[data-season] and, unless the visitor turned it off, data-holiday="on".
// holiday.css styles everything built here.
(function () {
  var KEY = "holiday"; // matches HOLIDAY_KEY in src/lib/holiday.ts
  var root = document.documentElement;
  if (!root.dataset.season) return;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", decorate);
  else decorate();

  function el(tag, attrs, html) {
    var node = document.createElement(tag);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    if (html) node.innerHTML = html;
    return node;
  }

  function decorate() {
    var lights = el("div", { class: "lights", "aria-hidden": "true" }, new Array(65).join("<i></i>"));
    var toggle = el(
      "button",
      { class: "holiday-toggle", type: "button", "data-holiday-toggle": "", "aria-pressed": "false" },
      '<span aria-hidden="true">❄</span> Holiday mode <span class="track" aria-hidden="true"></span>',
    );
    document.body.prepend(lights);
    document.body.append(toggle);

    var meta = document.querySelector('meta[name="theme-color"]:not([media])');
    var chrome = meta && meta.content;

    function apply(on) {
      if (on) root.dataset.holiday = "on";
      else delete root.dataset.holiday;
      toggle.setAttribute("aria-pressed", String(on));
      if (meta) meta.content = on ? "#3d9b4a" : chrome;
    }

    toggle.addEventListener("click", function () {
      var on = root.dataset.holiday !== "on";
      try {
        if (on) localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, "off");
      } catch (e) {}
      apply(on);
    });
    apply(root.dataset.holiday === "on");
  }
})();
