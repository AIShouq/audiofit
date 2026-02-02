const els = {
  workoutToggleBtn: document.getElementById("workoutToggleBtn"),
  repeatBtn: document.getElementById("repeatBtn"),
  cameraToggleBtn: document.getElementById("cameraToggleBtn"),
  panicBtn: document.getElementById("panicBtn"),

  // صار عندنا صندوق واحد فقط للتوجيهات
  alertText: document.getElementById("alertText"),
  srPolite: document.getElementById("srPolite"),
  srAssertive: document.getElementById("srAssertive"),

  workoutStatus: document.getElementById("workoutStatus"),
  cameraStatus: document.getElementById("cameraStatus"),
  speechStatus: document.getElementById("speechStatus"),

  camVideo: document.getElementById("camVideo"),
};

const state = {
  workoutActive: false,
  cameraOn: false,
  cameraStream: null,

  speechEnabled: true,
  chosenVoice: null,

  speaking: false,
  instructionQueue: [],
  alertQueue: [],

  // لمنع نطق التنبيهات أثناء الشرح
  scriptInProgress: false,

  // حفظ آخر جملة شرح للتوافق مع إعادة التعليمات
  lastExplanationText: "",

  // المرحلة الحالية
  phase: "idle", // idle | explaining | corrections | counting

  monitorTimer: null,
};

function setPolite(text) {
  els.srPolite.textContent = text;
}
function setAssertive(text) {
  els.srAssertive.textContent = text;
}

function setUI(text) {
  // نفس الصندوق يعرض كل شيء (شرح/تنبيه)
  els.alertText.textContent = text;
  // نخليها polite حتى ما تكون مزعجة لقارئ الشاشة
  setPolite(text);
}

function setStatus() {
  if (els.workoutStatus) {
    els.workoutStatus.textContent = `التمرين: ${state.workoutActive ? "نشط" : "غير نشط"}`;
  }
  if (els.cameraStatus) {
    els.cameraStatus.textContent = `الكاميرا: ${state.cameraOn ? "تعمل" : "متوقفة"}`;
  }
  if (els.speechStatus) {
    els.speechStatus.textContent = `الصوت: ${state.speechEnabled ? "جاهز" : "متوقف"}`;
  }
}

function ensureVoices() {
  if (!("speechSynthesis" in window)) {
    state.speechEnabled = false;
    setStatus();
    return;
  }

  const load = () => {
    const voices = speechSynthesis.getVoices() || [];
    if (!voices.length) return;

    const arSA = voices.filter(v => (v.lang || "").toLowerCase() === "ar-sa");
    const arAny = voices.filter(v => (v.lang || "").toLowerCase().startsWith("ar"));
    const candidates = arSA.length ? arSA : (arAny.length ? arAny : voices);

    // Best effort لصوت أنثى إن وجد
    const femaleHint = candidates.find(v => /female|woman|zira|sara|salma|fatima|layan|aisha/i.test(v.name));
    state.chosenVoice = femaleHint || candidates[0];
    setStatus();
  };

  load();
  speechSynthesis.onvoiceschanged = load;
}

/* ========= نظام نطق بدون تداخل ========= */

function enqueueInstruction(text) {
  // تعليمات: تُعرض وتُنطق
  setUI(text);
  state.lastExplanationText = text;
  if (!state.speechEnabled) return;

  state.instructionQueue.push(text);
  processSpeech();
}

function enqueueCorrection(text) {
  // تصحيح: يُعرض ويُنطق لكن فقط إذا انتهى الشرح
  setUI(text);
  setAssertive(text);

  if (!state.speechEnabled) return;
  state.alertQueue.push(text);
  processSpeech();
}

function processSpeech() {
  if (!state.speechEnabled) return;
  if (state.speaking) return;

  // 1) التعليمات أولاً
  if (state.instructionQueue.length) {
    speak(state.instructionQueue.shift(), "polite");
    return;
  }

  // 2) التصحيحات بعد انتهاء الشرح فقط
  if (!state.scriptInProgress && state.alertQueue.length) {
    speak(state.alertQueue.shift(), "assertive");
    return;
  }
}

function speak(text, mode) {
  const u = new SpeechSynthesisUtterance(text);
  if (state.chosenVoice) u.voice = state.chosenVoice;
  u.lang = state.chosenVoice?.lang || "ar-SA";
  u.rate = 1.0;
  u.pitch = 1.1;
  u.volume = 1.0;

  state.speaking = true;

  u.onend = () => {
    state.speaking = false;
    processSpeech();
  };
  u.onerror = () => {
    state.speaking = false;
    processSpeech();
  };

  speechSynthesis.speak(u);

  if (mode === "assertive") setAssertive(text);
  else setPolite(text);
}

function panicStop() {
  try { speechSynthesis.cancel(); } catch(e) {}
  state.speaking = false;
  state.instructionQueue = [];
  state.alertQueue = [];
  state.scriptInProgress = false;
  setUI("تم إيقاف الصوت فورًا.");
  setAssertive("تم إيقاف الصوت فورًا.");
}

/* ========= الشرح + 4 تنبيهات متسلسلة + عد التكرارات ========= */

const explanationScript = [
  "سنبدأ تمرين بايسيب كيرل. تأكد أن المكان حولك آمن وخالٍ من العوائق.",
  "قف باستقامة. اجعل الظهر مستقيمًا والكتفين للخلف بدون شد زائد.",
  "أمسك الوزن بقبضة مريحة. حافظ على المعصم مستقيمًا قدر الإمكان بدون كسر للمعصم.",
  "ثبّت الكوع قريبًا من الجسم. الحركة تكون من الساعد، وليس من الكتف.",
  "ارفع الوزن ببطء وبشكل متحكم للأعلى حتى مستوى مريح، بدون دفع الكوع للأمام.",
  "توقف لحظة قصيرة في الأعلى، ثم انزل ببطء وبنفس التحكم.",
  "التنفس: ازفر أثناء الرفع، وخذ نفسًا أثناء النزول."
];

const correctionsSequence = [
  "تنبيه: ثبّت كوعك قريبًا من جسمك.",
  "تنبيه: حافظ على معصمك مستقيمًا.",
  "تنبيه: خفف السرعة وكن متحكمًا.",
  "تنبيه: تجنب تأرجح الجسم وابق ثابتًا."
];

function startWorkout() {
  state.workoutActive = true;
  state.phase = "explaining";
  state.scriptInProgress = true; // يمنع نطق التصحيحات أثناء الشرح
  setStatus();

  els.workoutToggleBtn.textContent = "إيقاف التمرين";
  if (els.repeatBtn) els.repeatBtn.disabled = false;

  // 1) الشرح
  explanationScript.forEach(line => enqueueInstruction(line));

  // بعد انتهاء الشرح، نبدأ مرحلة التنبيهات المتسلسلة
  waitUntilInstructionsEnd(() => startCorrectionsPhase());
}

function startCorrectionsPhase() {
  state.phase = "corrections";
  state.scriptInProgress = false; // الآن يسمح بنطق التصحيحات (لكن لا يوجد تعليمات)
  processSpeech();

  // 2) 4 تنبيهات متسلسلة (كل 5 ثواني)
  let i = 0;
  state.monitorTimer = setInterval(() => {
    if (!state.workoutActive) return;

    if (i >= correctionsSequence.length) {
      stopCorrectionsTimer();
      startCountingPhase(); // بعدها العد
      return;
    }

    enqueueCorrection(correctionsSequence[i]);
    i++;
  }, 5000);
}

function startCountingPhase() {
  state.phase = "counting";
  // أثناء العد لا نبي تصحيحات
  stopCorrectionsTimer();

  enqueueInstruction("الآن سنبدأ العد. استعد.");

  enqueueInstruction("تكرار رقم 1. ارفع ببطء ثم انزل ببطء.");
  for (let i = 2; i <= 8; i++) {
    enqueueInstruction(`تكرار رقم ${i}.`);
  }
  enqueueInstruction("انتهت الجولة. أداء ممتاز.");
}

function stopCorrectionsTimer() {
  if (state.monitorTimer) clearInterval(state.monitorTimer);
  state.monitorTimer = null;
}

function waitUntilInstructionsEnd(onDone) {
  const check = setInterval(() => {
    const noInstructionsLeft = state.instructionQueue.length === 0;
    const notSpeaking = !state.speaking;

    if (noInstructionsLeft && notSpeaking) {
      clearInterval(check);
      onDone();
    }
  }, 250);
}

function stopWorkout() {
  state.workoutActive = false;
  state.phase = "idle";
  state.scriptInProgress = false;

  stopCorrectionsTimer();
  state.instructionQueue = [];
  state.alertQueue = [];
  try { speechSynthesis.cancel(); } catch(e) {}
  state.speaking = false;

  setStatus();
  els.workoutToggleBtn.textContent = "ابدأ التمرين";
  if (els.repeatBtn) els.repeatBtn.disabled = true;

  setUI("تم إيقاف التمرين.");
}

function toggleWorkout() {
  if (!state.workoutActive) startWorkout();
  else stopWorkout();
}

/* ========= زر إعادة التعليمات: يعيد الشرح فقط ========= */

function repeatExplanationOnly() {
  if (!state.workoutActive) {
    // حتى لو ما بدأ التمرين، نعيد الشرح كمرجع
    explanationScript.forEach(line => enqueueInstruction(line));
    return;
  }

  // أثناء التمرين: أعد الشرح فقط بدون تنبيهات وبدون عد
  stopCorrectionsTimer();
  state.alertQueue = []; // لا تصحيحات
  state.phase = "explaining";
  state.scriptInProgress = true; // يمنع التصحيحات

  explanationScript.forEach(line => enqueueInstruction(line));

  // بعد ما يخلص الشرح المعاد، نرجع لنفس المرحلة اللي كان عليها قبل؟
  // حسب طلبك: إعادة التعليمات = شرح فقط. وبعدها يرجع يكمل الطبيعي بدون تنبيهات إضافية.
  waitUntilInstructionsEnd(() => {
    state.scriptInProgress = false;
    state.phase = "counting"; // نعتبره يكمل بدون تنبيهات
    processSpeech();
    setUI("تمت إعادة شرح التمرين.");
  });
}

/* ========= كاميرا Toggle ========= */

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    enqueueInstruction("الكاميرا غير مدعومة على هذا الجهاز.");
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    state.cameraStream = stream;
    els.camVideo.srcObject = stream;
    state.cameraOn = true;
    if (els.cameraToggleBtn) els.cameraToggleBtn.textContent = "إيقاف الكاميرا";
    setStatus();
    enqueueInstruction("تم تشغيل الكاميرا.");
  } catch (e) {
    enqueueInstruction("لم أتمكن من تشغيل الكاميرا. تأكد من إعطاء الإذن.");
  }
}

function stopCamera() {
  if (!state.cameraStream) return;
  state.cameraStream.getTracks().forEach(t => t.stop());
  state.cameraStream = null;
  els.camVideo.srcObject = null;
  state.cameraOn = false;
  if (els.cameraToggleBtn) els.cameraToggleBtn.textContent = "تشغيل الكاميرا";
  setStatus();
  enqueueInstruction("تم إيقاف الكاميرا.");
}

function toggleCamera() {
  if (!state.cameraOn) startCamera();
  else stopCamera();
}

/* ========= اختصارات (تبقى شغالة) ========= */

document.addEventListener("keydown", (e) => {
  const tag = (e.target?.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea") return;

  const k = e.key.toLowerCase();
  if (e.key === "Escape") { e.preventDefault(); panicStop(); return; }
  if (k === "s") { e.preventDefault(); toggleWorkout(); }
  if (k === "r") { e.preventDefault(); repeatExplanationOnly(); }
  if (k === "c") { e.preventDefault(); toggleCamera(); }
});

/* ========= ربط الأزرار ========= */

function init() {
  ensureVoices();
  setStatus();

  setUI('اضغط على زر "ابدأ التمرين" للبدء.');

  els.workoutToggleBtn.addEventListener("click", toggleWorkout);
  if (els.repeatBtn) els.repeatBtn.addEventListener("click", repeatExplanationOnly);
  if (els.cameraToggleBtn) els.cameraToggleBtn.addEventListener("click", toggleCamera);
  els.panicBtn.addEventListener("click", panicStop);
}

document.addEventListener("DOMContentLoaded", init);
