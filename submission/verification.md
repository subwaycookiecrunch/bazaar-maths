# Prototype verification · 27 November 2026 IST

Test host was an Apple Silicon Mac with Docker Desktop 29.4.0 and Chrome. Whisper ran on CPU inside Docker. The two-teacher pupil pilot is proposed.

## Live microphone path

The first Docker milestone used Chrome’s physical microphone and MediaRecorder, with a locally synthesised Hindi utterance played through the Mac speakers. Whisper recognised the round-to-₹100 explanation. The screen showed `₹100 + ₹100 + ₹100 = ₹300`. This exercised the microphone, browser recorder, same-origin endpoint, real model and maths state. The speech source was synthetic. The later clean build also captured two parts of a synthesised Hindi sentence through the physical microphone with a 1.6-second pause between them. The app stayed in listening mode through the pause, then displayed the ₹300 working when stopped.

## Recorded audio

- Bundled Kokoro recordings were played from the sample picker and passed as WAV bytes to the same recognition endpoint as microphone turns.
- The final `python3 tests/audio_check.py` run passed all seven scenarios and one digital-silence input against the clean Docker build.
- The notebook lesson displayed ₹298 for the unallocated deduction and replaced that row with ₹294 after “Har copy ke.” The three printed ₹98 tags stayed visible. Three ₹2 deductions appeared under the notebooks.
- English grouping clips produced `₹196 + ₹98 = ₹294`. A Hindi split recording produced `₹270 + ₹24 = ₹294` in the browser test. A Hindi answer-only clip triggered “कैसे निकाला?” with empty working.
- A recorded deduction of ₹7 showed ₹293. The next recording said six was meant and seven was rejected. The same row changed to ₹294.
- The four-pencil lesson used four printed ₹49 tags, four ₹50 working values and a ₹4 total deduction. It ended at ₹196.
- Short Hindi and English turns took roughly 7–9 seconds for inference on this host. Device performance and pronunciation can change recognition latency and accuracy.

## Parser-only

`node --test tests/lesson.test.mjs` passed 11 tests. These cover spoken scope replacement, total confirmation, multi-operation and mixed-script phrases in one turn, method grouping and splitting across turns, answer-only and unclear text, number correction, new quantities including a five-item fixture, reset and hidden challenge answers, direct multiplication and repeated addition.

## Docker build and browser

The Python server and JavaScript voice, parser and lesson modules contain 962 lines, excluding the test code, markup, styles and generated assets.

Copied the runnable source and bundled assets into a temporary directory with no `.env`, credentials, local model files or Git history. Ran `docker compose up --build`, opened the main screen in Chrome and exercised sample speech against that container. The initial dependency build showed a passing SHA-256 check for the model. Subsequent clean-directory builds reused Docker build layers. Chrome desktop and 390 px phone emulation were checked, with an additional 320 px width check on the initial board. The browser test confirmed that reset removed previous equations and transcripts, a simulated microphone denial kept the sample option available, and the paper challenge displayed its four printed prices and the unanswered expression.

The demo was captured from the clean Docker app. FFprobe reported 150 seconds with H.264 video and AAC audio. Visual checks showed ₹298 at 0:16.5, ₹294 by 0:27.3, and the grouping and four-pencil screens later in the cut. The edit condenses processing waits and uses labelled synthetic speech.

## Failures encountered

- An early hardware recording hit the backend’s busy response while another recognizer test was active. The isolated retry passed.
- Initial eSpeak NG clips were poorly recognised by Whisper Small. The shipped audio was regenerated with Kokoro and validated with Whisper Large v3 Turbo.
- A Hindi grouping sample was transcribed as ₹116 instead of the spoken ₹196. The app asked for clarification and left the working empty. The demo uses labelled synthetic English grouping clips. The Hindi grouping phrasing is covered by parser tests.
- A later pass missed “नब्बे” in the Hindi split clip and requested another amount. The bundled split fixture now uses a labelled English recording.
- Whisper sometimes joined a Hindi number and its following particle, such as “सौकी”. The parser now recognises those forms and the regression is covered by a unit assertion.
- The UI asks again for missing or unclear details. The prototype still needs evaluation with live child speech, background noise and a wider range of accents.

## Follow-up on free-form additions and wait time

- Fourteen parser tests passed after adding chained adjustments. Coverage includes “fir maine isme 3 rupaye badhaye,” per-item additions, later number corrections, and revising an unresolved deduction after another operation.
- The updated Docker CPU app interpreted four recorded turns and produced ₹300, ₹294 and ₹297 as expected. The recorded addition request took 14.14 seconds on this Mac in that run.
- The same pinned model on the Apple Silicon Metal path handled six recorded requests in 0.50–1.48 seconds each. All seven existing audio scenarios plus digital silence passed there.
- In Chrome, the physical mic captured a synthetic Hindi version of the addition phrase played through the Mac speakers. The board advanced from ₹294 to ₹297 in 1.49 seconds after recording stopped. The printed ₹98 tags and earlier equations stayed visible.

## Follow-up on ₹20 and recording length

- Reproduced garbled, repeated syllables by sending a padded recording and then returning to short turns with the previous dynamic flash-attention windows. Metal now uses the model’s fixed standard window. Docker CPU turns use compact windows with flash attention disabled.
- The Metal app recognised five interleaved Hindi and Hinglish ₹20 fixtures, including AAC with added pauses, in about two seconds per request. All produced `₹20 + ₹20 + ₹20 = ₹60`.
- The physical microphone in the Codex browser captured a synthetic version of the learner’s phrase played through the speakers. The browser displayed three ₹20 working prices, the original ₹98 price tags, and ₹60. Editing the recognised words also recalculated the turn in the browser.
- The seven recorded lesson scenarios, digital silence and fifteen parser tests passed on the updated local path.

## Follow-up on conversational speech

- The updated parser passed eighteen unit tests. Regression cases include a correction that names the old total instead of the previous deduction, an explanation that only names the items, and a Whisper segment that echoes the end of the previous line.
- Seven fresh synthetic spoken turns passed the local speech-to-maths pipeline. These covered Hindi rounding and subtraction in one turn, a Hindi three-operation explanation ending in ₹102, an informal English explanation ending in ₹294, grouping, a change from ₹50 to ₹20, correcting an addition from ₹3 per item to ₹3 total, and an unfinished explanation. The native requests took roughly 2–4 seconds on this Mac. The seven original audio scenarios and digital silence also passed.
- The updated Docker CPU build processed the full Hindi rounding-and-deduction recording in a separate container without credentials. It showed ₹300 followed by ₹294, despite Whisper echoing the final phrase.
- The Codex browser check rendered the multi-step written explanation and appended a new spoken-style step through the text fallback. The microphone-opening check waited on browser capture; cancellation returned the page to ready. The new audio cases used synthetic recordings through the local recognizer.
- Stopped only the Whisper worker in the isolated preview. Bazaar Maths started a new worker, returned to ready and recognised the next multi-step recording.
- After moving the browser from the stopped test preview to the live app, confirmed that a stalled microphone-open request timed out and returned the controls to ready. Then ran the three labelled audio samples in that browser and observed ₹300 → ₹298 → ₹294 on the board.

## Spoken quantities and everyday Hindi

- Reproduced the original failure with both “maine 5 copy 500 ki maan li” and “मैंने पाँच कॉपी पाँच सौ की मान ली”. The earlier code saved ₹500, lost the count and drew the three worksheet notebooks.
- **Physical microphone.** Chrome recorded the laptop microphone while synthetic Hindi played through its speakers. At 1280 × 820 the microphone heard “मैंने पांच कॉपी पांच सो की मान ली”. Saying “हर कॉपी के लिए” committed ₹2,500. At a 375 × 812 viewport “कुल मिलाकर” committed ₹500 for all five. The original three ₹98 tags and five working copies stayed visible. Stopping the microphone to receiving the transcript took 2.15–2.30 seconds on this Mac. Both layouts ran without horizontal overflow or JavaScript errors. These were desktop microphone tests using two viewport sizes.
- **Recorded speech.** Eleven fresh local Kokoro recordings went through the speech endpoint. Seven scenario checks covered the exact phrase, both price scopes, new working prices, and corrections over later adjustments. Five copies at ₹36, a per-copy deduction changed from ₹7 to ₹9, then ₹17 added to the bill yielded ₹180, ₹135 and ₹152. No new learner recordings were added to the app.
- **Text and browser checks.** Twenty-six JavaScript tests and five Python voice tests passed. The browser also handled a requested unit price, a discount on the entire bill, a delivery fee, an English surcharge, and a spoken refund on a five-copy basket. Separate unrelated time remarks left the working intact. A keyboard choice, reset, corrected text, and the compact drawing for a 50-item basket passed at 375 px width.
- **Observed errors.** The fast Kokoro speaker-to-microphone version of the exact phrase was garbled. The slower local Lekha voice passed. A clipped four-word recording also lost both number words. Recognition of spontaneous child speech and classroom noise still needs a pupil trial.
