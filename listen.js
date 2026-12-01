/* Shipholm listen.js – a child reads a line aloud, the app learns which words were heard.
 *
 *   <script src="https://api.shipholm.com/listen.js"></script>
 *   const rec = await ShipholmListen.start();          // after a tap: asks for the microphone
 *   ...the child reads...
 *   const r = await rec.check("Katten sover på mattan"); // stops and checks
 *   // r = {all: true|false, score: 0..1, words: [{word, ok}], heard, total, silent}
 *
 * The recording goes to Shipholm's speech recognition in Sweden, is compared with the line and
 * thrown away: nothing is kept, and the app never gets what was heard – only the match.
 * Show ShipholmListen.notice (or your own words saying the same) where the child records.
 */
(function () {
  "use strict";
  var ENDPOINT = "https://api.shipholm.com/listen";
  var NOTICE = "Inspelningen skickas till Shipholms taligenkänning i Sverige, jämförs med texten och " +
    "raderas direkt. Inget sparas.";

  function pickType() {
    var types = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"];
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return "";
    for (var i = 0; i < types.length; i++) if (MediaRecorder.isTypeSupported(types[i])) return types[i];
    return "";
  }

  function send(blob, expect) {
    var form = new FormData();
    form.append("expect", expect);
    form.append("audio", blob, "rec");
    return fetch(ENDPOINT, { method: "POST", body: form, credentials: "omit" }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (!res.ok) {
          var err = new Error(body.error || ("listen: " + res.status));
          err.status = res.status;
          err.reason = body.reason;
          throw err;
        }
        return body;
      });
    });
  }

  function start(options) {
    options = options || {};
    var maxSeconds = Math.min(Math.max(options.maxSeconds || 15, 1), 30);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      return Promise.reject(new Error("this browser cannot record"));
    }
    return navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
      .then(function (stream) {
        var type = pickType();
        var recorder = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
        var chunks = [];
        var done = new Promise(function (resolve) {
          recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
          recorder.onstop = function () {
            stream.getTracks().forEach(function (t) { t.stop(); });
            resolve(new Blob(chunks, { type: (recorder.mimeType || type || "audio/webm").split(";")[0] }));
            chunks = [];
          };
        });
        var timer = setTimeout(function () { stop(); }, maxSeconds * 1000);
        function stop() {
          clearTimeout(timer);
          if (recorder.state !== "inactive") recorder.stop();
          return done;
        }
        recorder.start();
        return {
          stop: stop,
          cancel: function () { stop(); },
          check: function (expect) { return stop().then(function (blob) { return send(blob, expect); }); }
        };
      });
  }

  window.ShipholmListen = { start: start, check: send, notice: NOTICE };
})();
