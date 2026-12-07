// Keeps every phone field on the site (any <input type="tel">, in React forms and in the
// HTML-string quote panels alike) to phone characters, and stops a form from sending until
// the number has 7 to 15 digits. One delegated listener covers forms added later too.
// The quote API checks the number again (app/api/quote/route.ts).
const script = `(function(){
  var BAD = /[^0-9+()\\-.\\s]/g;
  var MSG = "Please enter a valid phone number (digits only, 7 to 15 numbers).";
  function isTel(el){ return el && el.tagName === "INPUT" && el.type === "tel"; }
  function check(el){
    var v = el.value.trim();
    var digits = v.replace(/\\D/g, "").length;
    var ok = !v ? !el.required : (!BAD.test(v) && digits >= 7 && digits <= 15);
    BAD.lastIndex = 0;
    el.setCustomValidity(ok ? "" : MSG);
    return ok;
  }
  document.addEventListener("input", function(e){
    var el = e.target;
    if (!isTel(el)) return;
    if (BAD.test(el.value)) {
      var pos = el.selectionStart, before = el.value.length;
      el.value = el.value.replace(BAD, "");
      try { var p = Math.max(0, pos - (before - el.value.length)); el.setSelectionRange(p, p); } catch (_) {}
    }
    BAD.lastIndex = 0;
    if (!el.inputMode) el.inputMode = "tel";
    check(el);
  }, true);
  document.addEventListener("submit", function(e){
    var tels = e.target.querySelectorAll ? e.target.querySelectorAll('input[type="tel"]') : [];
    for (var i = 0; i < tels.length; i++) {
      if (!check(tels[i])) {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.stopPropagation();
        tels[i].reportValidity();
        tels[i].focus();
        return;
      }
    }
  }, true);
})();`;

export default function PhoneFieldGuard() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
