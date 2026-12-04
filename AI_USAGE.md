# AI usage

- Grok Imagine generated the master still, three scene stills, and the 10-second source video.
- xAI voice (Ara) recorded the narration.
- `grok-4.5` wrote the strategy and storyboard JSON for the finished film.
- `grok-4.5` scored six frames for creative QA. Those scores were kept as returned, including the hair-continuity note.
- The application code was written with an AI coding agent.

A generated end line inside the video was rejected. The source clip had no readable brand type, and this FFmpeg build has no `drawtext` filter, so the call-to-action is a PNG end card composited with `overlay`.

The finished file was decoded with FFmpeg, the end card was inspected, and the automated tests were run against the real MP4 and small fixture clips.
