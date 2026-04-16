const API_BASE = "https://api.alquran.cloud/v1";
const SURAH_ENDPOINT = `${API_BASE}/surah`;
const TRANSLATION_EDITIONS_ENDPOINT = (id) =>
  `${API_BASE}/surah/${id}/editions/ur.junagarhi,ur.khan`;
const QURAN_FOUNDATION_BASE = "https://api.quran.com/api/v4";
const QURAN_AUDIO_BASE = "https://audio.qurancdn.com/";
const ARABIC_RECITATION_ID = 7;

/* ── Unique color palette for each surah (114 colors) ── */
const SURAH_COLORS = [
  "#6366f1","#818cf8","#7c3aed","#8b5cf6",  /* 1–4   */
  "#a855f7","#c084fc","#d946ef","#e879f9",  /* 5–8   */
  "#ec4899","#f472b6","#f43f5e","#fb7185",  /* 9–12  */
  "#ef4444","#f87171","#dc2626","#e53e3e",  /* 13–16 */
  "#f97316","#fb923c","#ea580c","#f59e0b",  /* 17–20 */
  "#fbbf24","#fcd34d","#eab308","#facc15",  /* 21–24 */
  "#84cc16","#a3e635","#65a30d","#4ade80",  /* 25–28 */
  "#10b981","#34d399","#059669","#6ee7b7",  /* 29–32 */
  "#06b6d4","#22d3ee","#0891b2","#67e8f9",  /* 33–36 */
  "#3b82f6","#60a5fa","#2563eb","#93c5fd",  /* 37–40 */
  "#6366f1","#818cf8","#a78bfa","#c4b5fd",  /* 41–44 */
  "#14b8a6","#2dd4bf","#0d9488","#5eead4",  /* 45–48 */
  "#f43f5e","#fb7185","#e11d48","#fda4af",  /* 49–52 */
  "#0ea5e9","#38bdf8","#0284c7","#7dd3fc",  /* 53–56 */
  "#d946ef","#e879f9","#c026d3","#f0abfc",  /* 57–60 */
  "#22c55e","#4ade80","#16a34a","#86efac",  /* 61–64 */
  "#eab308","#facc15","#ca8a04","#fde047",  /* 65–68 */
  "#6366f1","#818cf8","#4f46e5","#a5b4fc",  /* 69–72 */
  "#8b5cf6","#a78bfa","#7c3aed","#c4b5fd",  /* 73–76 */
  "#ec4899","#f472b6","#db2777","#fbcfe8",  /* 77–80 */
  "#06b6d4","#22d3ee","#0e7490","#a5f3fc",  /* 81–84 */
  "#10b981","#34d399","#047857","#6ee7b7",  /* 85–88 */
  "#f97316","#fb923c","#c2410c","#fed7aa",  /* 89–92 */
  "#3b82f6","#60a5fa","#1d4ed8","#bfdbfe",  /* 93–96 */
  "#a855f7","#c084fc","#9333ea","#e9d5ff",  /* 97–100*/
  "#f43f5e","#fb7185","#be123c","#fecdd3",  /* 101–104*/
  "#14b8a6","#2dd4bf","#0f766e","#99f6e4",  /* 105–108*/
  "#eab308","#facc15","#a16207","#fef08a",  /* 109–111*/
  "#d946ef","#6366f1","#22c55e",            /* 112–114*/
];

const homeView = document.getElementById("homeView");
const surahView = document.getElementById("surahView");
const surahListEl = document.getElementById("surahList");
const statusMessageEl = document.getElementById("statusMessage");
const surahSearchEl = document.getElementById("surahSearch");
const surahTitleEl = document.getElementById("surahTitle");
const surahMetaEl = document.getElementById("surahMeta");
const ayahContainerEl = document.getElementById("ayahContainer");
const backButtonEl = document.getElementById("backButton");
const themeToggleEl = document.getElementById("themeToggle");
const playSurahAudioEl = document.getElementById("playSurahAudio");
const audioStatusEl = document.getElementById("audioStatus");

let allSurahs = [];
let activeAudio = null;
let currentSurahAudio = [];
let currentUrduAudio = [];
let currentArabicSegments = [];
let currentSurahId = null;
let currentSurahHasBismillahIntro = false;
let playbackToken = 0;
let currentPlaybackContext = null;
let surahResumeState = null;
let ayahResumeState = null;
let activeAudioStopper = null;

/* ── Mobile audio unlock ──────────────────────────────────────────────
   iOS and Android block audio that isn't inside a direct user-gesture
   call stack. We pre-create & immediately pause a silent audio on the
   first tap so every subsequent .play() works — even chained ones.
─────────────────────────────────────────────────────────────────────── */
let _audioUnlocked = false;

function _unlockAudioOnce() {
  if (_audioUnlocked) return;
  _audioUnlocked = true;

  const silent = new Audio();
  // 1-sample silent WAV in base64
  silent.src =
    "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
  silent.volume = 0;

  // Also resume a shared AudioContext if the browser needs it
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
  } catch (_) {}

  silent.play().catch(() => {});
}

["touchstart", "touchend", "mousedown", "keydown"].forEach((evt) =>
  document.addEventListener(evt, _unlockAudioOnce, { once: true, passive: true })
);

init();

async function init() {
  applyStoredTheme();
  attachEvents();
  await loadSurahList();
  routeByHash();
}

function attachEvents() {
  surahSearchEl.addEventListener("input", () => {
    renderSurahList(surahSearchEl.value.trim());
  });

  backButtonEl.addEventListener("click", () => {
    location.hash = "";
  });

  if (themeToggleEl) themeToggleEl.addEventListener("click", toggleTheme);

  playSurahAudioEl.addEventListener("click", handleFullSurahButtonClick);

  window.addEventListener("hashchange", routeByHash);
}

function applyStoredTheme() {
  document.body.classList.add("dark");
}

function toggleTheme() {}

async function loadSurahList() {
  try {
    statusMessageEl.textContent = "Loading all 114 Surahs...";
    const response = await fetch(SURAH_ENDPOINT);
    if (!response.ok) {
      throw new Error("Surah list request failed.");
    }

    const data = await response.json();
    allSurahs = data.data || [];
    renderSurahList("");
  } catch (error) {
    statusMessageEl.textContent = "Could not load Surahs. Please refresh.";
  }
}

function renderSurahList(query) {
  const normalized = query.toLowerCase();
  const filtered = allSurahs.filter((surah) => {
    const byNumber = String(surah.number).includes(normalized);
    const byEnglish = surah.englishName.toLowerCase().includes(normalized);
    const byArabic = surah.name.toLowerCase().includes(normalized);
    return byNumber || byEnglish || byArabic;
  });

  if (filtered.length === 0) {
    surahListEl.innerHTML = "";
    statusMessageEl.textContent = "No Surah found for your search.";
    return;
  }

  statusMessageEl.textContent = `Showing ${filtered.length} Surah(s).`;
  surahListEl.innerHTML = filtered
    .map(
      (surah, index) => {
        const color = SURAH_COLORS[(surah.number - 1) % SURAH_COLORS.length] || "#6366f1";
        const rgb = hexToRgb(color);
        const typeLabel = surah.revelationType === "Meccan" ? "مکی" : "مدنی";
        return `
        <li class="surah-item">
          <button type="button" data-surah-id="${surah.number}"
            style="animation-delay: ${index * 0.02}s; --sc: ${color}; --sc-rgb: ${rgb}">
            <div class="sc-top">
              <div class="sc-number">${surah.number}</div>
              <div class="sc-type-badge">${typeLabel}</div>
            </div>
            <div class="sc-arabic">${surah.name}</div>
            <div class="sc-english">${surah.englishName}</div>
            <div class="sc-footer">
              <span class="sc-ayahs">${surah.numberOfAyahs} Ayahs</span>
              <span class="sc-arrow">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
              </span>
            </div>
          </button>
        </li>
      `;
      }
    )
    .join("");

  surahListEl.querySelectorAll("button[data-surah-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      location.hash = `#surah-${btn.dataset.surahId}`;
    });
  });
}

function routeByHash() {
  const hash = location.hash || "";
  const match = hash.match(/^#surah-(\d{1,3})$/);

  if (match) {
    const surahId = Number(match[1]);
    if (surahId >= 1 && surahId <= 114) {
      showSurahPage(surahId);
      return;
    }
  }

  showHomePage();
}

function showHomePage() {
  stopAudio();
  homeView.classList.remove("hidden");
  surahView.classList.add("hidden");
}

async function showSurahPage(surahId) {
  homeView.classList.add("hidden");
  surahView.classList.remove("hidden");
  currentSurahId = surahId;
  ayahContainerEl.innerHTML = "<p class='status'>Loading Surah...</p>";
  playSurahAudioEl.disabled = true;
  currentSurahAudio = [];
  currentUrduAudio = [];
  currentArabicSegments = [];
  stopAudio();

  try {
    const [translationPayload, arabicVerses, arabicAudioFiles] = await Promise.all([
      fetchTranslationSurahData(surahId),
      fetchArabicVerseWords(surahId),
      fetchArabicVerseAudio(surahId),
    ]);

    const editions = translationPayload.data || [];
    console.log(`📦 API returned ${editions.length} editions`);
    if (editions.length > 0) {
      console.log(`Edition 0 (Urdu text):`, editions[0]?.edition?.identifier);
      console.log(`Edition 1 (Urdu audio):`, editions[1]?.edition?.identifier);
    }
    
    const urdu = editions[0]?.ayahs || [];
    const urduAudio = editions[1]?.ayahs || [];
    const meta = editions[0] || {};
    const arabicAudioMap = new Map(arabicAudioFiles.map((file) => [file.verse_key, file]));

    currentSurahAudio = arabicVerses.map((verse) =>
      resolveArabicAudioUrl(arabicAudioMap.get(verse.verse_key)?.url || "")
    );
    currentUrduAudio = urduAudio.map((a) => resolveUrduAudioUrl(a.audio || ""));
    
    console.log(`📊 Loaded ${currentSurahAudio.length} Arabic audio files`);
    console.log(`📊 Loaded ${currentUrduAudio.length} Urdu audio files`);
    console.log(`📊 Sample Urdu audio URL:`, currentUrduAudio[0]);
    
    currentArabicSegments = arabicVerses.map((verse) =>
      normalizeArabicSegments(arabicAudioMap.get(verse.verse_key)?.segments || [])
    );
    resetSurahResumeState();
    resetAyahResumeState();
    playSurahAudioEl.disabled = !hasPlayableSurahAudio();
    updateFullSurahButtonText();

    surahTitleEl.textContent = `${meta.number}. ${meta.englishName} - ${meta.name}`;
    surahMetaEl.textContent = `${meta.englishNameTranslation || ""} • ${meta.numberOfAyahs || 0} Ayahs • ${meta.revelationType || ""}`;

        const shouldShowBismillahIntro = surahId !== 1;
    currentSurahHasBismillahIntro = shouldShowBismillahIntro;

    const BISMILLAH_WORDS = ["\u0628\u0650\u0633\u0652\u0645\u0650", "\u0671\u0644\u0644\u064e\u0651\u0647\u0650", "\u0671\u0644\u0631\u064e\u0651\u062d\u0652\u0645\u064e\u0670\u0646\u0650", "\u0671\u0644\u0631\u064e\u0651\u062d\u0650\u064a\u0645\u0650"];
    const bismillahArabicMarkup = BISMILLAH_WORDS
      .map((w, i) => `<span class="ayah-word" data-word-index="${i}">${escapeHtml(w)}</span>`)
      .join(" ");
    const bismillahUrduMarkup = wrapUrduWords("\u0634\u0631\u0648\u0639 \u06a9\u0631\u062a\u0627 \u06c1\u0648\u06ba \u0627\u0644\u0644\u06c1 \u062a\u0639\u0627\u0644\u06cc\u0670 \u06a9\u06d2 \u0646\u0627\u0645 \u0633\u06d2 \u062c\u0648 \u0628\u0691\u0627 \u0645\u06c1\u0631\u0628\u0627\u0646 \u0646\u06c1\u0627\u06cc\u062a \u0631\u062d\u0645 \u0648\u0627\u0644\u0627 \u06c1\u06d2");

    const bismillahCard = `
      <article class="ayah-card bismillah-card" data-ayah-index="-1">
        <div class="ayah-number" data-base-label="Opening">Opening</div>
        <div class="ayah-ar">${bismillahArabicMarkup}</div>
        <div class="translation-block">
          <p class="translation-label">Urdu Translation</p>
          <p class="ayah-ur">${bismillahUrduMarkup}</p>
        </div>
        <button class="ayah-audio-btn bismillah-audio-btn" type="button">
          &#9654; Play Bismillah Audio
        </button>
      </article>
    `;
    ayahContainerEl.innerHTML = (shouldShowBismillahIntro ? bismillahCard : "") + arabicVerses
      .map((ayah, index) => {
        const urduRaw = urdu[index]?.text || "ترجمہ دستیاب نہیں";
        const urduText = wrapUrduWords(urduRaw);
        const hasArabicAudio = Boolean(currentSurahAudio[index]);
        const ayahLabel = `Ayah ${ayah.verse_number}`;
        const arabicMarkup = renderArabicWords(ayah.words || []);
        return `
          <article class="ayah-card" data-ayah-index="${index}" style="animation-delay: ${index * 0.035}s">
            <div class="ayah-number" data-base-label="${ayahLabel}">${ayahLabel}</div>
            <div class="ayah-ar">${arabicMarkup}</div>
            <div class="translation-block">
              <p class="translation-label">Urdu Translation</p>
              <p class="ayah-ur">${urduText}</p>
            </div>
            ${
              hasArabicAudio
                ? `<button class="ayah-audio-btn" type="button" data-ayah-index="${index}" data-base-label="▶ Play Ayah (Arabic + Urdu)">
                    ▶ Play Ayah (Arabic + Urdu)
                  </button>`
                : ""
            }
          </article>
        `;
      })
      .join("");

    ayahContainerEl.querySelectorAll(".ayah-audio-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.classList.contains("bismillah-audio-btn")) {
          playBismillahIntroOnly();
          return;
        }
        const ayahIndex = Number(btn.dataset.ayahIndex ?? -1);
        handleAyahButtonClick(ayahIndex);
      });
    });
    updateAyahButtonText();
  } catch (error) {
    ayahContainerEl.innerHTML = "<p class='status'>Could not load this Surah. Please try again.</p>";
  }
}

function stopAudio() {
  const previousContext = currentPlaybackContext;
  const resumeTime = activeAudio && Number.isFinite(activeAudio.currentTime)
    ? activeAudio.currentTime
    : 0;

  if (previousContext?.type === "surah") {
    resetAyahResumeState();
    surahResumeState = {
      ayahIndex: previousContext.ayahIndex,
      phase: previousContext.phase,
      time: Math.max(0, resumeTime),
    };
  } else if (previousContext?.type === "ayah") {
    resetSurahResumeState();
    ayahResumeState = {
      ayahIndex: previousContext.ayahIndex,
      phase: previousContext.phase,
      time: Math.max(0, resumeTime),
    };
  }

  playbackToken += 1;
  if (activeAudioStopper) {
    activeAudioStopper();
    activeAudioStopper = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.src = "";
    activeAudio.load();
    activeAudio = null;
  }
  currentPlaybackContext = null;
  clearAyahHighlight();
  updateAudioStatus("");
  playSurahAudioEl.disabled = !hasPlayableSurahAudio();
  updateFullSurahButtonText();
  updateAyahButtonText();
}

function playAudioUrl(url) {
  if (!url) return;
  stopAudio();
  activeAudio = new Audio(url);
  activeAudio.play().catch(() => {
    alert("Audio could not be played in this browser.");
  });
}

async function playAyahWithTranslation(ayahIndex) {
  const arabicUrl = currentSurahAudio[ayahIndex];
  if (!arabicUrl) return;

  const hasResumeForThisAyah = ayahResumeState?.ayahIndex === ayahIndex;
  const ayahStartPhase = hasResumeForThisAyah ? ayahResumeState.phase : "arabic";
  const ayahStartTime = hasResumeForThisAyah ? ayahResumeState.time : 0;

  stopAudio();
  resetSurahResumeState();
  if (!hasResumeForThisAyah) {
    resetAyahResumeState();
  }
  updateFullSurahButtonText();
  const thisRunToken = playbackToken;

  if (ayahStartPhase === "arabic") {
    currentPlaybackContext = { type: "ayah", ayahIndex, phase: "arabic" };
    updateAyahButtonText();
    setAyahHighlight(ayahIndex, "arabic");
    const arabicPlayed = await playSingleAudio(arabicUrl, thisRunToken, ayahStartTime, {
      ayahIndex,
      phase: "arabic",
      segments: currentArabicSegments[ayahIndex] || [],
    });
    if (!arabicPlayed || thisRunToken !== playbackToken) {
      if (thisRunToken === playbackToken) {
        currentPlaybackContext = null;
        updateAyahButtonText();
      }
      return;
    }
  }

  const urduUrl = await ensureUrduAudioForAyah(ayahIndex);
  if (!urduUrl) {
    if (thisRunToken === playbackToken) {
      currentPlaybackContext = null;
      resetAyahResumeState();
      clearAyahHighlight();
      updateAyahButtonText();
    }
    return;
  }

  currentPlaybackContext = { type: "ayah", ayahIndex, phase: "urdu" };
  updateAyahButtonText();
  setAyahHighlight(ayahIndex, "urdu");
  const urduStartTime = ayahStartPhase === "urdu" ? ayahStartTime : 0;
  await playSingleAudio(urduUrl, thisRunToken, urduStartTime, {
    ayahIndex,
    phase: "urdu",
  });
  if (thisRunToken === playbackToken) {
    currentPlaybackContext = null;
    resetAyahResumeState();
    clearAyahHighlight();
    updateAyahButtonText();
  }
}

async function playCompleteSurah() {
  if (!currentSurahAudio.some(Boolean)) return;
  stopAudio();
  resetAyahResumeState();
  const thisRunToken = playbackToken;
  updateFullSurahButtonText();

  try {
    const startAyahIndex = surahResumeState?.ayahIndex ?? 0;
    const startPhase = surahResumeState?.phase ?? "arabic";
    const startTime = surahResumeState?.time ?? 0;
    resetSurahResumeState();
    updateFullSurahButtonText();

    console.log(`🎬 Starting full Surah playback (${currentSurahAudio.length} ayahs)`);

    if (currentSurahHasBismillahIntro && startAyahIndex === 0) {
      const bismillahAudio = await getBismillahAudioUrls();
      if (bismillahAudio.arabicUrl) {
        currentPlaybackContext = { type: "surah", ayahIndex: -1, phase: "arabic" };
        setAyahHighlight(-1, "arabic");
        updateFullSurahButtonText();
        updateAudioStatus("🎵 Playing Opening Bismillah (Arabic)");
        const introArabicPlayed = await playSingleAudio(bismillahAudio.arabicUrl, thisRunToken, 0, {
          ayahIndex: -1,
          phase: "arabic",
          segments: [],
        });
        if (!introArabicPlayed || thisRunToken !== playbackToken) {
          updateAudioStatus("");
          return;
        }
      }
      if (bismillahAudio.urduUrl) {
        currentPlaybackContext = { type: "surah", ayahIndex: -1, phase: "urdu" };
        setAyahHighlight(-1, "urdu");
        updateFullSurahButtonText();
        updateAudioStatus("🎵 Playing Opening Bismillah (Urdu)");
        const introUrduPlayed = await playSingleAudio(bismillahAudio.urduUrl, thisRunToken, 0, {
          ayahIndex: -1,
          phase: "urdu",
        });
        if (!introUrduPlayed || thisRunToken !== playbackToken) {
          updateAudioStatus("");
          return;
        }
      }
    }

    for (let i = startAyahIndex; i < currentSurahAudio.length; i += 1) {
      const arabicUrl = currentSurahAudio[i];

      if (!arabicUrl) {
        console.log(`⏭️ Skipping ayah ${i+1} - no Arabic audio`);
        continue;
      }

      if (i !== startAyahIndex || startPhase === "arabic") {
        currentPlaybackContext = { type: "surah", ayahIndex: i, phase: "arabic" };
        updateFullSurahButtonText();
        setAyahHighlight(i, "arabic");
        updateAudioStatus(`🎵 Playing Arabic - Ayah ${i+1}/${currentSurahAudio.length}`);
        const arabicStartTime = i === startAyahIndex && startPhase === "arabic" ? startTime : 0;
        console.log(`🎵 Playing Arabic ayah ${i+1}/${currentSurahAudio.length}`);
        const arabicPlayed = await playSingleAudio(arabicUrl, thisRunToken, arabicStartTime, {
          ayahIndex: i,
          phase: "arabic",
          segments: currentArabicSegments[i] || [],
        });
        if (!arabicPlayed) {
          console.warn(`❌ Arabic ayah ${i+1} failed`);
          updateAudioStatus("");
          return;
        }
        if (thisRunToken !== playbackToken) {
          console.log(`🛑 Playback stopped (token mismatch at Arabic ${i+1})`);
          updateAudioStatus("");
          return;
        }
      }

      const urduUrl = await ensureUrduAudioForAyah(i);
      if (urduUrl) {
        currentPlaybackContext = { type: "surah", ayahIndex: i, phase: "urdu" };
        updateFullSurahButtonText();
        setAyahHighlight(i, "urdu");
        updateAudioStatus(`🎵 Playing Urdu - Ayah ${i+1}/${currentSurahAudio.length}`);
        const urduStartTime = i === startAyahIndex && startPhase === "urdu" ? startTime : 0;
        console.log(`🎵 Playing Urdu ayah ${i+1}/${currentSurahAudio.length}`, urduUrl);
        
        try {
          const urduPlayed = await playSingleAudio(urduUrl, thisRunToken, urduStartTime, {
            ayahIndex: i,
            phase: "urdu",
          });
          if (!urduPlayed) {
            console.warn(`❌ Urdu ayah ${i+1} failed - URL: ${urduUrl}`);
          } else {
            console.log(`✅ Urdu ayah ${i+1} completed successfully`);
          }
        } catch (err) {
          console.error(`❌ Urdu ayah ${i+1} error:`, err);
        }
        
        if (thisRunToken !== playbackToken) {
          console.log(`🛑 Playback stopped (token mismatch at Urdu ${i+1})`);
          updateAudioStatus("");
          return;
        }
      } else {
        console.warn(`⚠️ No Urdu audio URL for ayah ${i+1}`);
      }
    }

    console.log(`✅ All ayahs completed.`);
  } finally {
    if (thisRunToken === playbackToken) {
      activeAudio = null;
      currentPlaybackContext = null;
      resetSurahResumeState();
      clearAyahHighlight();
      updateAudioStatus("");
      playSurahAudioEl.disabled = !hasPlayableSurahAudio();
      updateFullSurahButtonText();
    }
  }
}

async function playBismillahIntroOnly() {
  if (!currentSurahHasBismillahIntro) return;
  stopAudio();
  resetAyahResumeState();
  resetSurahResumeState();
  const thisRunToken = playbackToken;
  try {
    const bismillahAudio = await getBismillahAudioUrls();
    if (bismillahAudio.arabicUrl) {
      currentPlaybackContext = { type: "ayah", ayahIndex: -1, phase: "arabic" };
      setAyahHighlight(-1, "arabic");
      updateAyahButtonText();
      updateAudioStatus("🎵 Playing Opening Bismillah (Arabic)");
      const introArabicPlayed = await playSingleAudio(bismillahAudio.arabicUrl, thisRunToken, 0, {
        ayahIndex: -1,
        phase: "arabic",
        segments: [],
      });
      if (!introArabicPlayed || thisRunToken !== playbackToken) return;
    }
    if (bismillahAudio.urduUrl) {
      currentPlaybackContext = { type: "ayah", ayahIndex: -1, phase: "urdu" };
      setAyahHighlight(-1, "urdu");
      updateAyahButtonText();
      updateAudioStatus("🎵 Playing Opening Bismillah (Urdu)");
      await playSingleAudio(bismillahAudio.urduUrl, thisRunToken, 0, {
        ayahIndex: -1,
        phase: "urdu",
      });
    }
  } finally {
    if (thisRunToken === playbackToken) {
      currentPlaybackContext = null;
      updateAudioStatus("");
      updateAyahButtonText();
    }
  }
}

function handleFullSurahButtonClick() {
  if (currentPlaybackContext?.type === "surah") {
    stopAudio();
    return;
  }

  playCompleteSurah();
}

function handleAyahButtonClick(ayahIndex) {
  if (!currentSurahAudio[ayahIndex]) return;

  if (currentPlaybackContext?.type === "ayah" && currentPlaybackContext.ayahIndex === ayahIndex) {
    stopAudio();
    updateAyahButtonText();
    return;
  }

  playAyahWithTranslation(ayahIndex);
}

function hasPlayableSurahAudio() {
  return currentSurahAudio.some(Boolean);
}

function resetSurahResumeState() {
  surahResumeState = null;
}

function resetAyahResumeState() {
  ayahResumeState = null;
}

function updateFullSurahButtonText() {
  if (currentPlaybackContext?.type === "surah") {
    playSurahAudioEl.textContent = "⏹ Stop Full Surah";
    return;
  }
  if (surahResumeState) {
    playSurahAudioEl.textContent = "▶ Resume Full Surah";
    return;
  }
  playSurahAudioEl.textContent = "🔊 Play Full Surah (Arabic + Urdu)";
}

function updateAudioStatus(message) {
  if (!audioStatusEl) return;
  if (message) {
    audioStatusEl.textContent = message;
    audioStatusEl.classList.add("active");
  } else {
    audioStatusEl.classList.remove("active");
    audioStatusEl.textContent = "";
  }
}

function updateAyahButtonText() {
  ayahContainerEl.querySelectorAll(".ayah-audio-btn").forEach((button) => {
    const ayahIndex = Number(button.dataset.ayahIndex ?? -1);
    const baseLabel = button.dataset.baseLabel || "▶ Play Ayah (Arabic + Urdu)";

    if (currentPlaybackContext?.type === "ayah" && currentPlaybackContext.ayahIndex === ayahIndex) {
      button.textContent = "⏹ Stop Ayah";
      return;
    }

    if (ayahResumeState?.ayahIndex === ayahIndex) {
      button.textContent = "▶ Resume Ayah";
      return;
    }

    button.textContent = baseLabel;
  });
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}

function hexToRgb(hex) {
  const m = hex.replace("#","").match(/.{2}/g);
  if (!m) return "99,102,241";
  return `${parseInt(m[0],16)},${parseInt(m[1],16)},${parseInt(m[2],16)}`;
}

/* Wrap each Urdu word in a span for highlighting */
function wrapUrduWords(text) {
  if (!text || !text.trim()) return text;
  return text
    .trim()
    .split(/(\s+)/)
    .map((token) => {
      if (/^\s+$/.test(token)) return token;
      return `<span class="urdu-word">${escapeHtml(token)}</span>`;
    })
    .join("");
}

function renderArabicWords(words) {
  let highlightedWordIndex = 0;
  return words
    .map((word) => {
      const text = escapeHtml(word.text_uthmani || "");
      if (word.char_type_name === "word") {
        const markup = `<span class="ayah-word" data-word-index="${highlightedWordIndex}">${text}</span>`;
        highlightedWordIndex += 1;
        return markup;
      }
      return `<span class="ayah-end-mark">${text}</span>`;
    })
    .join(" ");
}

function clearAyahHighlight() {
  ayahContainerEl.querySelectorAll(".ayah-card").forEach((card) => {
    card.classList.remove("is-active", "is-urdu-phase");
    card.querySelectorAll(".ayah-word").forEach((word) => {
      word.classList.remove("is-read", "is-current");
    });
    card.querySelectorAll(".urdu-word").forEach((word) => {
      word.classList.remove("is-current", "is-read");
    });
    const numberEl = card.querySelector(".ayah-number");
    if (!numberEl) return;
    const base = numberEl.dataset.baseLabel;
    if (base) numberEl.textContent = base;
  });
}

function setAyahHighlight(ayahIndex, phase) {
  if (!Number.isInteger(ayahIndex) || ayahIndex < 0) return;
  clearAyahHighlight();
  const card = ayahContainerEl.querySelector(`.ayah-card[data-ayah-index="${ayahIndex}"]`);
  if (!card) return;

  card.classList.add("is-active");
  if (phase === "urdu" || phase === "sindhi") {
    card.classList.add("is-urdu-phase");
    clearWordHighlight(ayahIndex);
    clearUrduHighlight(ayahIndex);
  }

  const numberEl = card.querySelector(".ayah-number");
  if (numberEl) {
    const base = numberEl.dataset.baseLabel || numberEl.textContent;
    const phaseText =
      phase === "urdu"
        ? "Urdu audio playing"
        : phase === "sindhi"
          ? "Sindhi audio playing"
          : "Arabic audio playing";
    numberEl.textContent = `${base} • ${phaseText}`;
  }

  card.scrollIntoView({ behavior: "smooth", block: "center" });
}

function clearWordHighlight(ayahIndex) {
  const wordEls = ayahContainerEl.querySelectorAll(
    `.ayah-card[data-ayah-index="${ayahIndex}"] .ayah-word`
  );
  wordEls.forEach((word) => {
    word.classList.remove("is-read", "is-current");
  });
}

function updateWordHighlightProgress(ayahIndex, currentTime, duration, segments = []) {
  const wordEls = ayahContainerEl.querySelectorAll(
    `.ayah-card[data-ayah-index="${ayahIndex}"] .ayah-word`
  );
  if (wordEls.length === 0) return;

  const currentMs = currentTime * 1000;
  let currentWordIndex = 0;

  if (segments.length > 0) {
    const activeSegment =
      segments.find((segment) => currentMs >= segment.startMs && currentMs < segment.endMs) ||
      [...segments].reverse().find((segment) => currentMs >= segment.startMs) ||
      segments[0];
    currentWordIndex = Math.min(wordEls.length - 1, activeSegment.wordIndex);
  } else {
    const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
    const progress = safeDuration > 0 ? Math.min(Math.max(currentTime / safeDuration, 0), 0.9999) : 0;
    currentWordIndex = Math.min(wordEls.length - 1, Math.floor(progress * wordEls.length));
  }

  wordEls.forEach((word, index) => {
    word.classList.toggle("is-read", index < currentWordIndex);
    word.classList.toggle("is-current", index === currentWordIndex);
  });
}

/* Highlight Urdu words progressively during Urdu audio playback */
function updateUrduWordProgress(ayahIndex, currentTime, duration) {
  const selector = ayahIndex === -1
    ? `.bismillah-card .urdu-word`
    : `.ayah-card[data-ayah-index="${ayahIndex}"] .urdu-word`;
  const urduWordEls = ayahContainerEl.querySelectorAll(selector);
  if (urduWordEls.length === 0) return;

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progress = safeDuration > 0
    ? Math.min(Math.max(currentTime / safeDuration, 0), 0.9999)
    : 0;
  const urduIdx = Math.min(urduWordEls.length - 1, Math.floor(progress * urduWordEls.length));

  urduWordEls.forEach((w, i) => {
    w.classList.toggle("is-current", i === urduIdx);
  });
}

function clearUrduHighlight(ayahIndex) {
  const selector = ayahIndex === -1
    ? `.bismillah-card .urdu-word`
    : `.ayah-card[data-ayah-index="${ayahIndex}"] .urdu-word`;
  ayahContainerEl.querySelectorAll(selector).forEach((w) => w.classList.remove("is-current"));
}

function playSingleAudio(url, token, startAtSeconds = 0, syncContext = null) {
  return new Promise((resolve) => {
    if (!url || token !== playbackToken) {
      resolve(false);
      return;
    }

    activeAudio = new Audio();
    activeAudio.preload = "auto";
    let settled = false;
    let loadTimeout = null;

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (loadTimeout) clearTimeout(loadTimeout);
      activeAudio?.removeEventListener("ended", onEnded);
      activeAudio?.removeEventListener("error", onError);
      activeAudio?.removeEventListener("loadedmetadata", onLoadedMetadata);
      activeAudio?.removeEventListener("timeupdate", onTimeUpdate);
      activeAudio?.removeEventListener("canplay", onCanPlay);
      if (activeAudioStopper === stopPlayback) {
        activeAudioStopper = null;
      }
      resolve(ok);
    };

    const onEnded = () => finish(true);
    const onError = (e) => {
      console.error("❌ Audio error for URL:", url, activeAudio.error);
      finish(false);
    };
    const stopPlayback = () => finish(false);
    const onLoadedMetadata = () => {
      if (!startAtSeconds || !Number.isFinite(startAtSeconds)) return;
      const maxSeek = Number.isFinite(activeAudio.duration)
        ? Math.max(0, activeAudio.duration - 0.25)
        : startAtSeconds;
      activeAudio.currentTime = Math.min(startAtSeconds, maxSeek);
    };
    const onCanPlay = () => {
      if (loadTimeout) {
        clearTimeout(loadTimeout);
        loadTimeout = null;
      }
    };
    const onTimeUpdate = () => {
      if (!syncContext) return;
      if (syncContext.phase === "arabic") {
        updateWordHighlightProgress(
          syncContext.ayahIndex,
          activeAudio.currentTime,
          activeAudio.duration,
          syncContext.segments || []
        );
      } else if (syncContext.phase === "urdu") {
        updateUrduWordProgress(
          syncContext.ayahIndex,
          activeAudio.currentTime,
          activeAudio.duration
        );
      }
    };

    activeAudio.addEventListener("ended", onEnded, { once: true });
    activeAudio.addEventListener("error", onError, { once: true });
    activeAudio.addEventListener("loadedmetadata", onLoadedMetadata, { once: true });
    activeAudio.addEventListener("canplay", onCanPlay, { once: true });
    activeAudio.addEventListener("timeupdate", onTimeUpdate);
    activeAudioStopper = stopPlayback;

    /* Longer timeout on mobile networks */
    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    loadTimeout = setTimeout(() => {
      console.warn("⏱️ Audio loading timeout for:", url);
      finish(false);
    }, isMobile ? 30000 : 15000);

    activeAudio.src = url;
    activeAudio.load();

    if (activeAudio.readyState >= 1) {
      onLoadedMetadata();
    }

    if (syncContext?.phase === "arabic") {
      clearUrduHighlight(syncContext.ayahIndex);
      updateWordHighlightProgress(
        syncContext.ayahIndex,
        startAtSeconds,
        activeAudio.duration,
        syncContext.segments || []
      );
    } else if (syncContext?.phase === "urdu") {
      clearWordHighlight(syncContext.ayahIndex);
    } else if (syncContext) {
      clearWordHighlight(syncContext.ayahIndex);
    }

    /* Play with retry — mobile browsers sometimes need a second attempt
       after the audio has loaded enough data (canplay event) */
    const tryPlay = () =>
      activeAudio.play().catch((err) => {
        if (err.name === "NotAllowedError") {
          /* Audio still blocked — wait for next user gesture via unlock */
          console.warn("🔇 Audio blocked by browser policy, waiting for unlock...");
          const retryOnUnlock = () => {
            activeAudio.play().catch(() => finish(false));
          };
          document.addEventListener("touchstart", retryOnUnlock, { once: true });
          document.addEventListener("mousedown", retryOnUnlock, { once: true });
        } else if (err.name === "NotSupportedError" || err.name === "AbortError") {
          finish(false);
        } else {
          console.error("❌ Play failed:", err);
          finish(false);
        }
      });

    if (activeAudio.readyState >= 3) {
      tryPlay();
    } else {
      activeAudio.addEventListener("canplay", tryPlay, { once: true });
    }
  });
}

async function fetchTranslationSurahData(surahId) {
  const response = await fetch(TRANSLATION_EDITIONS_ENDPOINT(surahId));
  if (!response.ok) {
    throw new Error("Translation surah request failed.");
  }
  return response.json();
}

async function fetchArabicVerseWords(surahId) {
  return fetchAllPaginatedResults((page) =>
    `${QURAN_FOUNDATION_BASE}/verses/by_chapter/${surahId}?words=true&fields=text_uthmani&word_fields=text_uthmani,char_type_name&per_page=50&page=${page}`,
    "verses"
  );
}

async function fetchArabicVerseAudio(surahId) {
  return fetchAllPaginatedResults((page) =>
    `${QURAN_FOUNDATION_BASE}/recitations/${ARABIC_RECITATION_ID}/by_chapter/${surahId}?fields=segments,duration,url,verse_key&per_page=50&page=${page}`,
    "audio_files"
  );
}

async function fetchAllPaginatedResults(buildUrl, key) {
  const records = [];
  let page = 1;

  while (page) {
    const response = await fetch(buildUrl(page));
    if (!response.ok) {
      throw new Error("Paginated request failed.");
    }
    const payload = await response.json();
    records.push(...(payload[key] || []));
    page = payload.pagination?.next_page ?? null;
  }

  return records;
}

function resolveArabicAudioUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${QURAN_AUDIO_BASE}${url}`;
}

function resolveUrduAudioUrl(url) {
  if (!url) return "";
  const normalized = String(url).trim();
  if (!normalized) return "";
  if (normalized.startsWith("//")) return `https:${normalized}`;
  if (normalized.startsWith("http://")) return `https://${normalized.slice("http://".length)}`;
  return normalized;
}

async function ensureUrduAudioForAyah(ayahIndex) {
  const existingUrl = currentUrduAudio[ayahIndex];
  if (existingUrl) return existingUrl;
  if (!currentSurahId) return "";
  const ayahNumber = ayahIndex + 1;
  try {
    const response = await fetch(`${API_BASE}/ayah/${currentSurahId}:${ayahNumber}/ur.junagarhi`);
    if (!response.ok) return "";
    const payload = await response.json();
    const fetchedUrl = resolveUrduAudioUrl(payload?.data?.audio || "");
    if (fetchedUrl) {
      currentUrduAudio[ayahIndex] = fetchedUrl;
    }
    return fetchedUrl;
  } catch (error) {
    console.warn(`⚠️ Urdu fallback fetch failed for ${currentSurahId}:${ayahNumber}`);
    return "";
  }
}

async function getBismillahAudioUrls() {
  try {
    const [arabicRes, urduRes] = await Promise.all([
      fetch(`${API_BASE}/ayah/1:1/ar.alafasy`),
      fetch(`${API_BASE}/ayah/1:1/ur.khan`),
    ]);
    const arabicPayload = arabicRes.ok ? await arabicRes.json() : null;
    const urduPayload = urduRes.ok ? await urduRes.json() : null;
    return {
      arabicUrl: resolveUrduAudioUrl(arabicPayload?.data?.audio || ""),
      urduUrl: resolveUrduAudioUrl(urduPayload?.data?.audio || ""),
    };
  } catch (error) {
    console.warn("⚠️ Could not load Bismillah intro audio");
    return { arabicUrl: "", urduUrl: "" };
  }
}

function normalizeArabicSegments(segments) {
  return segments
    .filter((segment) => Array.isArray(segment) && segment.length >= 4)
    .map((segment) => ({
      wordIndex: Math.max(0, Number(segment[0]) || 0),
      startMs: Math.max(0, Number(segment[2]) || 0),
      endMs: Math.max(0, Number(segment[3]) || 0),
    }));
}

