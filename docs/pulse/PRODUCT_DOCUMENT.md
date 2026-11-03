# Pulse — Product Document

**Version:** 1.1
**Last Updated:** June 10, 2026
**Status:** All 11 Development Phases Complete

---

## Table of Contents

1. [Product Overview](#1-product-overview)
2. [Architecture & Tech Stack](#2-architecture--tech-stack)
3. [Platform Administration](#3-platform-administration)
4. [Authentication & Security](#4-authentication--security)
5. [Workspace Management](#5-workspace-management)
6. [Channels & Conversations](#6-channels--conversations)
7. [Messaging](#7-messaging)
8. [Threads & Replies](#8-threads--replies)
9. [Reactions & Emoji](#9-reactions--emoji)
10. [File Sharing & Media](#10-file-sharing--media)
11. [Search](#11-search)
12. [Notifications & Alerts](#12-notifications--alerts)
13. [Presence & Status](#13-presence--status)
14. [Focus Mode & AI Catch-Up](#14-focus-mode--ai-catch-up)
15. [AI-Powered Features](#15-ai-powered-features)
16. [Voice & Video Huddles](#16-voice--video-huddles)
17. [Polls](#17-polls)
18. [Task Management](#18-task-management)
19. [Workflow Automations](#19-workflow-automations)
20. [Webhooks & Integrations](#20-webhooks--integrations)
21. [Analytics & Reporting](#21-analytics--reporting)
22. [Audit Logging](#22-audit-logging)
23. [Keyboard Shortcuts & Slash Commands](#23-keyboard-shortcuts--slash-commands)
24. [Theming & Branding](#24-theming--branding)
25. [Mobile Responsiveness](#25-mobile-responsiveness)
26. [Onboarding](#26-onboarding)
27. [Real-Time Engine](#27-real-time-engine)
28. [Database Schema](#28-database-schema)
29. [API Reference Summary](#29-api-reference-summary)
30. [API Documentation (Swagger)](#30-api-documentation-swagger)
31. [Deployment & Infrastructure](#31-deployment--infrastructure)

---

## 1. Product Overview

Pulse is a next-generation, multi-tenant team communication platform built to compete with Slack, Microsoft Teams, and Discord. It is built entirely from scratch with no reliance on open-source messaging frameworks.

### Core Differentiators

| Differentiator | Description |
|---|---|
| **AI-Powered Smart Notifications** | Priority triage (urgent/normal/low) with intelligent filtering |
| **Inline Visible Threads** | Thread previews with overlapping avatars and reply counts directly in the channel |
| **Semantic Search** | AI-powered vector similarity search using pgvector embeddings alongside full-text keyword search |
| **Focus Mode with AI Catch-Up** | Timed focus sessions with AI-generated summaries of missed messages |
| **Morning Digest** | AI-powered daily briefing auto-triggered after 4+ hours of absence |
| **Superior Audio/Video** | WebRTC mesh huddles with screen sharing and annotation |
| **Self-Hostable** | Full control over data and infrastructure |
| **No Per-Feature Paywalls** | Enterprise features available across all tiers |

### Target Users

- Startups and SMBs looking for a modern Slack alternative
- Enterprises requiring self-hosted communication with audit compliance
- Teams that need AI-assisted productivity built into their messaging platform

---

## 2. Architecture & Tech Stack

### System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Frontend (React SPA)                 │
│              http://localhost:9901 (Vite)                │
├──────────────────────┬──────────────────────────────────┤
│     REST API (/api)  │     WebSocket (/ws)              │
├──────────────────────┴──────────────────────────────────┤
│              Backend (Express + TypeScript)              │
│                  http://localhost:9900                   │
├─────────────────────────┬───────────────────────────────┤
│   PostgreSQL (:9902)    │       Redis (:9903)           │
└─────────────────────────┴───────────────────────────────┘
```

### Technology Stack

| Layer | Technology | Version |
|---|---|---|
| **Backend Runtime** | Node.js + TypeScript | TS 5.3.3 |
| **Web Framework** | Express | 4.18.2 |
| **Database** | PostgreSQL | via pg 8.11.3 |
| **Cache / Pub-Sub** | Redis | 4.6.12 |
| **Real-Time** | WebSocket (ws library) | 8.16.0 |
| **Authentication** | JWT + bcryptjs + TOTP (speakeasy) | — |
| **Frontend Framework** | React | 18.3.1 |
| **Build Tool** | Vite | 5.1.0 |
| **CSS Framework** | Tailwind CSS | 3.4.1 |
| **State Management** | Zustand | 4.5.0 |
| **Routing** | React Router | 6.22.0 |
| **Validation** | Zod | 3.22.4 |
| **HTTP Client** | Axios | 1.6.x |
| **Animations** | Framer Motion | — |
| **Markdown** | marked + highlight.js + DOMPurify | — |
| **Email** | Nodemailer | 6.9.8 |
| **AI Providers** | OpenAI, Google Gemini, Anthropic Claude | Multi-provider |
| **Vector Search** | pgvector | 0.6.0 |
| **API Docs** | swagger-ui-express | — |

### Port Allocation

| Service | Port |
|---|---|
| API Backend | 9900 |
| Frontend Dev Server | 9901 |
| PostgreSQL | 9902 |
| Redis | 9903 |

### Project Structure

```
pulse/
├── backend/
│   ├── src/
│   │   ├── database/        # Schema, migrations, DB pool
│   │   ├── middleware/       # Auth, rate limiting, role checks
│   │   ├── modules/         # Feature route modules (34 files)
│   │   │   ├── auth/        # Login, TOTP, password reset
│   │   │   ├── channels/    # Channels, bookmarks, sections
│   │   │   ├── messages/    # Messages, threads, drafts, scheduling
│   │   │   ├── users/       # Profile, presence, quiet hours
│   │   │   ├── notifications/
│   │   │   ├── files/       # Upload, storage, retrieval
│   │   │   ├── search/      # Full-text search engine
│   │   │   ├── focus/       # Focus mode sessions
│   │   │   ├── digest/      # AI morning digest
│   │   │   ├── polls/       # In-channel polls
│   │   │   ├── tasks/       # Task management
│   │   │   ├── automations/ # Workflow engine
│   │   │   ├── webhooks/    # Outgoing webhooks
│   │   │   ├── analytics/   # Channel & workspace analytics
│   │   │   ├── audit/       # Audit log
│   │   │   ├── emojis/      # Custom emoji uploads
│   │   │   ├── invites/     # Workspace invite links
│   │   │   └── super-admin/ # Platform admin routes
│   │   ├── swagger/         # OpenAPI 3.0.3 spec & Swagger UI
│   │   ├── types/           # TypeScript type definitions
│   │   ├── utils/           # JWT, AI, embeddings, response helpers
│   │   ├── websocket/       # WebSocket server & handlers
│   │   └── index.ts         # Express app entry point
│   ├── uploads/             # File storage directory
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/      # UI components (36+ files)
│   │   │   ├── analytics/   # Analytics dashboards
│   │   │   ├── automations/ # Workflow builder
│   │   │   ├── channel/     # Channel UI, browser, panels
│   │   │   ├── common/      # EmojiPicker, GifPicker, ThemePicker
│   │   │   ├── digest/      # Morning digest modal
│   │   │   ├── focus/       # Focus mode interface
│   │   │   ├── huddle/      # WebRTC huddle UI
│   │   │   ├── layout/      # AppLayout, Sidebar, MainPanel
│   │   │   ├── messaging/   # MessageItem, MessageInput, threads
│   │   │   ├── notifications/
│   │   │   ├── onboarding/  # Setup wizard
│   │   │   ├── saved/       # Saved items panel
│   │   │   ├── search/      # Search modal
│   │   │   ├── super-admin/ # Admin dashboard components
│   │   │   ├── tasks/       # Task panel & Kanban board
│   │   │   ├── user/        # Profile modal, people directory
│   │   │   └── workspace/   # Workspace settings, rail
│   │   ├── pages/           # Page-level route components
│   │   ├── stores/          # Zustand state stores (6 files)
│   │   ├── services/        # API client & WebSocket
│   │   └── App.tsx          # React Router configuration
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── package.json
├── docs/                    # Documentation
└── start.sh                 # Development startup script
```

---

## 3. Platform Administration

### Super Admin Portal

The super admin portal provides platform-level management accessible at `/super-admin/login`.

**Authentication:** Hardcoded passphrase-based login (not tied to any user account).

**Capabilities:**

| Feature | Route | Description |
|---|---|---|
| **Dashboard** | `/super-admin/dashboard` | Platform overview with key metrics |
| **Tenant Management** | `/super-admin/tenants` | Create, update, list tenants with user counts |
| **Tenant Statistics** | `/super-admin/tenants/stats` | Cross-tenant platform statistics |
| **Email Settings** | `/super-admin/email-settings` | Configure SMTP or Gmail OAuth2 for transactional emails |
| **AI Providers** | `/super-admin/ai-providers` | Register and configure LLM providers (OpenAI, Gemini, Anthropic) with priority routing |
| **Platform Audit Log** | `/super-admin/audit` | Platform-wide audit trail for administrative actions |
| **Platform Analytics** | `/super-admin/platform-analytics` | System-wide KPIs, usage trends, and health metrics |
| **Billing** | `/super-admin/billing` | Subscription and plan management per tenant |

### Tenant Plans

Tenants can be assigned to: `free`, `starter`, `pro`, `business`, or `enterprise` plans.

### AI Provider Management

The super admin configures AI providers that are available to all tenants:

- **Supported Providers:** OpenAI, Google Gemini, Anthropic Claude
- **Configuration:** API keys, model IDs, custom base URLs (for self-hosted models)
- **Priority Routing:** Separate priority settings for chat, template, and voice tasks
- **Fallback:** Automatic provider selection based on priority when the primary is unavailable

---

## 4. Authentication & Security

### User Authentication

| Feature | Description |
|---|---|
| **Email + Password Login** | Standard credential-based login scoped to tenant slug |
| **JWT Access Tokens** | 15-minute expiry, Bearer token in Authorization header |
| **Refresh Token Rotation** | 30-day refresh tokens with single-use rotation and revocation |
| **Password Reset** | Email-based forgot password flow with time-limited reset tokens |
| **Onboarding Link** | New users set their password via a one-time onboarding URL |
| **Logout** | Revokes refresh token server-side |

### Two-Factor Authentication (TOTP)

Full TOTP-based 2FA using the speakeasy library:

1. **Setup:** `POST /auth/totp/setup` — generates TOTP secret and QR code
2. **Enable:** `POST /auth/totp/enable` — verifies a code and activates 2FA
3. **Login Challenge:** When 2FA is enabled, login requires a TOTP code
4. **Disable:** `DELETE /auth/totp` — disables 2FA (requires verification code)
5. **Status Check:** `GET /auth/totp/status` — returns whether 2FA is active

### Security Middleware

| Layer | Implementation |
|---|---|
| **Helmet** | HTTP security headers (CSP, HSTS, X-Frame-Options) |
| **CORS** | Restricted to configured frontend URL |
| **Rate Limiting (Global)** | 500 requests per 15 minutes |
| **Rate Limiting (Auth)** | 20 requests per 15 minutes |
| **Payload Limits** | 10MB max JSON body |
| **Compression** | gzip response compression |
| **Input Validation** | Zod schema validation on request bodies |

### Role-Based Access Control

| Role | Capabilities |
|---|---|
| **owner** | Full workspace control, billing, delete workspace |
| **admin** | Manage channels, members, settings, automations, webhooks |
| **member** | Standard messaging, channel creation, file upload |
| **guest** | Limited access to specific channels |

---

## 5. Workspace Management

### Workspace Features

Each tenant has a workspace that serves as the primary collaboration container.

| Feature | Description |
|---|---|
| **Workspace Info** | Name, icon URL, welcome message |
| **Member Management** | List members with roles, presence, and activity timestamps |
| **Branding** | Custom workspace name, icon, and welcome message |
| **Onboarding Completion** | Track and mark onboarding status for the workspace |

### Invite System

Workspace admins can create shareable invite links:

| Property | Options |
|---|---|
| **Label** | Custom name for the invite link |
| **Expiry** | 1 day, 7 days, 30 days, or never |
| **Max Uses** | Limit how many times a link can be used |
| **Token** | 32-byte cryptographically random base64url token |

**Invite Flow:**
1. Admin creates invite link with expiry and max uses
2. Invitee visits `/join/:token` — sees workspace name and details (public endpoint)
3. Invitee authenticates and joins via `POST /join/:token`
4. Use count increments; link deactivates when max uses reached or expired
5. Admin can revoke active links at any time

### Channel Sections

Users can organize their sidebar channels into personal sections:

- Create named sections (e.g., "Projects", "Teams", "Important")
- Assign channels to sections with custom ordering
- Collapse/expand sections
- Reorder sections by position
- Delete sections (channels return to default list)

---

## 6. Channels & Conversations

### Channel Types

| Type | Description |
|---|---|
| **Public** | Open to all workspace members, discoverable via Channel Browser |
| **Private** | Invite-only, hidden from non-members |
| **Direct Message (DM)** | 1-on-1 private conversation |
| **Group DM** | Multi-party private conversation |

### Channel Features

| Feature | Description |
|---|---|
| **Create / Delete** | Create channels with name, type, and optional topic |
| **Topic** | Set and update channel topic (displayed in header) |
| **Archive** | Archive channels to remove from active lists |
| **Member Management** | Add/remove members from channels |
| **Unread Counts** | Per-channel unread message count in sidebar |
| **Last Message Preview** | Shows most recent message in channel list |
| **Notification Preferences** | Per-channel: all, mentions only, or muted |
| **Mute** | Suppress all notifications from a channel |
| **Channel Browser** | Browse and join public channels from a searchable list |
| **Channel Export** | Export channel history as JSON or CSV |

### Channel Bookmarks

Each channel can have a bookmarks bar with saved links:

- Add bookmarks with a URL and optional emoji icon
- Quick access to frequently used resources
- Delete bookmarks when no longer needed

---

## 7. Messaging

### Core Messaging

| Feature | Description |
|---|---|
| **Send Messages** | Rich text messages with Markdown support |
| **Edit Messages** | Edit sent messages with full edit history tracking |
| **Delete Messages** | Soft-delete with "[deleted]" placeholder |
| **Pin Messages** | Pin important messages to a channel (viewable in Pinned panel) |
| **Save Messages** | Bookmark messages to a personal Saved Items list |
| **Forward Messages** | Forward a message to another channel with optional note |
| **Message Priority** | Messages can be flagged as urgent, normal, or low priority |

### Rich Text & Formatting

Messages support GitHub-Flavored Markdown:

| Format | Syntax |
|---|---|
| **Bold** | `**text**` |
| **Italic** | `*text*` |
| **Inline Code** | `` `code` `` |
| **Code Block** | ` ``` language ... ``` ` with syntax highlighting |
| **Blockquote** | `> text` |
| **Links** | Auto-detected and rendered as clickable |

**Rendering Pipeline:** marked (Markdown parser) → highlight.js (syntax highlighting) → DOMPurify (XSS sanitization)

### @Mentions

- Type `@` to trigger user autocomplete dropdown
- Mention any workspace member by display name
- Mentioned users receive a notification of type `mention`
- Mentions are highlighted in the rendered message

### Link Unfurling

When a message contains a URL, the backend fetches metadata (title, description, image) and attaches a rich preview card to the message.

### Message Drafts

- Drafts auto-save as you type (per channel)
- Drafts persist across page navigation
- Restored when returning to a channel
- Explicit delete when no longer needed

### Scheduled Messages

- Schedule a message for any future date/time
- View all scheduled messages in a list
- Cancel scheduled messages before they send
- Background processor sends due messages every 30 seconds

### Reminders

- Set reminders on any message or create standalone reminders
- Time parsing supports minutes (`30m`), hours (`2h`), and days (`1d`)
- Background processor delivers reminders every 30 seconds via WebSocket notification
- List and delete active reminders

### Message Edit History

Every edit to a message is recorded in the `message_edits` table, providing a complete audit trail of changes with timestamps.

---

## 8. Threads & Replies

### Threading Model

- Any message can become a thread parent
- Replies are linked via `thread_id` referencing the parent message
- Thread replies appear in a dedicated Thread Panel (right sidebar)
- Inline thread previews show in the main channel with overlapping member avatars, reply count, and last reply timestamp

### Thread Read Tracking

- `thread_reads` table tracks per-user, per-thread read state
- Unread dot indicator on threads with new replies
- `POST /messages/:id/thread-read` marks a thread as read
- Threads panel shows all workspace threads with unread indicators

---

## 9. Reactions & Emoji

### Emoji Reactions

- Click to add emoji reactions to any message
- Multiple users can react with the same emoji (grouped display)
- Reaction tooltips show which users reacted on hover
- Remove your own reaction by clicking again
- Unique constraint: one reaction per user per emoji per message

### Emoji Picker

- Full searchable emoji picker with categorized browsing
- **8 Categories:** Smileys, People, Animals, Food, Travel, Activities, Objects, Symbols
- **Recent Emojis:** Last 24 used emojis stored in localStorage
- **Workspace Custom Emojis:** Shown in a dedicated "Workspace" category

### Custom Emoji

- Workspace admins can upload custom emoji (PNG, GIF, WebP, JPEG)
- Max size: 512KB per emoji
- Stored in `/uploads/emoji` directory
- Available in the emoji picker under a Workspace category
- Delete custom emoji by name

### GIF Picker

- Powered by Tenor API integration
- Search GIFs with debounced input (400ms)
- Featured GIFs displayed when search is empty
- Masonry 2-column layout
- Selected GIF URL sent as a regular message
- "Powered by Tenor" attribution footer

---

## 10. File Sharing & Media

### File Upload

| Property | Value |
|---|---|
| **Max File Size** | 50 MB (configurable up to 100 MB) |
| **Max Files Per Upload** | 10 |
| **Storage** | Local disk (`/uploads` directory) |
| **Upload Method** | Multipart form data (multer) |
| **File Naming** | UUID-based with original extension preserved |

### Supported File Types

| Category | Types |
|---|---|
| **Images** | JPEG, PNG, GIF, WebP, SVG |
| **Documents** | PDF, Word (.doc, .docx), Excel, PowerPoint |
| **Text** | Plain text files |
| **Audio** | MP3, WAV, OGG |
| **Video** | MP4, WebM |
| **Archives** | ZIP |

### File Features

| Feature | Description |
|---|---|
| **Drag & Drop** | Drop files directly onto the message input |
| **Image Preview** | Inline thumbnail with lightbox on click |
| **Audio Player** | Custom player with play/pause, progress scrubber, duration display |
| **Video Playback** | Inline video player |
| **Download** | Direct download link for all file types |
| **File Search** | Search files by original filename |
| **Attach After Send** | Attach files to an already-sent message |

### Voice Messages

- Record voice messages directly from the message input
- Uses browser MediaRecorder API
- Recording overlay with live timer (mm:ss)
- Cancel or send buttons during recording
- Uploaded as audio files via the standard file upload endpoint
- Rendered as inline audio player with custom UI

---

## 11. Search

### Full-Text Search

Accessible via `Cmd+K` / `Ctrl+K` keyboard shortcut or the search icon.

**Searchable Content:**

| Type | What's Searched |
|---|---|
| **Messages** | Message content across all accessible channels |
| **Channels** | Channel names and topics |
| **Users** | Display names and email addresses |
| **Files** | Original filenames |

### Semantic Search (AI-Powered)

Pulse supports vector-based semantic search using pgvector embeddings, enabling natural-language queries that find conceptually related messages — not just exact keyword matches.

| Feature | Description |
|---|---|
| **Vector Embeddings** | Messages are embedded using OpenAI `text-embedding-3-small` (1536 dimensions), with Google `text-embedding-004` as fallback |
| **pgvector Extension** | PostgreSQL `vector(1536)` column with HNSW cosine similarity index for fast nearest-neighbor search |
| **Similarity Threshold** | Results require a minimum 0.25 cosine similarity score |
| **Similarity Score** | Each result displays a "XX% match" relevance score |
| **Async Embedding** | Embeddings generated fire-and-forget on message create and edit — zero latency impact on messaging |
| **Admin Backfill** | `POST /api/search/backfill` processes all existing messages in batches of 50 |
| **Graceful Fallback** | Falls back to keyword search when no embedding provider is configured or pgvector is unavailable |
| **Status Check** | `GET /api/search/status` reports whether semantic search is available |

**Frontend:**
- "AI" toggle button in the search type bar (violet when active, hidden when pgvector unavailable)
- "Enable AI Search" button for admins when pgvector is available but backfill has not been run

**Storage:**
- `message_embeddings` table: `message_id UUID PK`, `embedding vector(1536)`, `model_used`, timestamps
- HNSW index: `idx_message_embeddings_hnsw USING hnsw (embedding vector_cosine_ops)`

### Advanced Search Filters

| Filter | Description |
|---|---|
| **From User** | Filter by message author (display name) |
| **In Channel** | Limit results to a specific channel |
| **After Date** | Messages sent after a specific date |
| **Before Date** | Messages sent before a specific date |
| **Type** | Filter by content type (messages, channels, users, files) |
| **Mode** | Keyword (default) or Semantic (AI) search mode |

---

## 12. Notifications & Alerts

### Notification Types

| Type | Trigger |
|---|---|
| **mention** | User is @mentioned in a message |
| **thread_reply** | New reply in a thread the user participates in |
| **dm** | New direct message received |
| **reaction** | Someone reacts to the user's message |
| **channel_activity** | Activity in channels the user follows |
| **system** | System-generated notifications (invites, admin actions) |

### Priority Triage

Notifications are categorized into three priority levels:

| Priority | Description |
|---|---|
| **Urgent** | Direct mentions, important DMs — always shown prominently |
| **Normal** | Thread replies, reactions — standard notification |
| **Low** | Channel activity, system notices — batched/quiet |

### Notification Features

| Feature | Description |
|---|---|
| **Notification Panel** | Dedicated panel with filter tabs by priority |
| **Unread Count** | Badge on the notification bell icon |
| **Urgent Count** | Separate count endpoint for urgent notifications |
| **Mark as Read** | Individual or bulk mark-all-as-read |
| **Delete** | Remove individual notifications |
| **Per-Channel Preferences** | All messages, mentions only, or muted per channel |
| **Notification Sounds** | Web Audio API sine wave chime on new notifications |

### Quiet Hours / Do Not Disturb

- **Quiet Hours Schedule:** Set start and end times for automatic DND
- **Enable/Disable Toggle:** Turn quiet hours on or off
- **Manual DND:** Set DND status via `/dnd` command or presence picker
- **Notification Suppression:** No notifications delivered during quiet hours

---

## 13. Presence & Status

### Presence States

| State | Icon | Description |
|---|---|---|
| **Online** | Green dot | User is actively using Pulse |
| **Away** | Yellow dot | User is idle or manually set away |
| **Do Not Disturb** | Red dot | Notifications suppressed |
| **Offline** | Gray dot | User is disconnected |

### Presence Features

- Real-time presence broadcast via WebSocket to all tenant users
- `formatLastSeen` helper shows human-readable "last active" timestamps
- Presence visible in sidebar, people directory, DM list, and huddle panels
- Slash commands: `/online`, `/away`, `/dnd` for quick status changes

### Custom Status

| Feature | Description |
|---|---|
| **Status Emoji** | Choose any emoji as your status icon |
| **Status Text** | Free-text status message |
| **Auto-Expiry** | Status automatically clears after: 30 minutes, 1 hour, 4 hours, today, or this week |
| **Expiry Display** | Shows "Status clears in X" countdown when expiry is set |
| **Check Expiry** | `GET /users/me/check-status-expiry` clears expired statuses |

---

## 14. Focus Mode & AI Catch-Up

### Focus Mode

Timed focus sessions that activate DND and track missed messages:

| Duration Option | Time |
|---|---|
| Quick Focus | 15 minutes |
| Pomodoro | 25 minutes |
| Deep Work | 45 minutes |
| Extended | 60 minutes |
| Marathon | 120 minutes |

### Focus Flow

1. User starts a focus session → presence set to DND
2. Timer counts down in the UI
3. All notifications suppressed during focus
4. On session end → AI generates a catch-up summary of missed messages
5. Summary stored in `focus_sessions` table for future reference
6. View history of past focus sessions (last 30)

### AI Catch-Up Summary

When a focus session ends, the AI summarizes:
- Important messages received during the focus period
- Threads that had activity
- Direct messages requiring attention
- Channel highlights

---

## 15. AI-Powered Features

### Multi-Provider AI System

Pulse supports multiple AI providers configured by the super admin:

| Provider | Models |
|---|---|
| **OpenAI** | GPT-4, GPT-3.5, etc. |
| **Google Gemini** | Gemini Pro, etc. |
| **Anthropic** | Claude Opus, Sonnet, Haiku |

**Provider Selection:** Automatic based on priority settings. Supports custom base URLs for self-hosted or proxied models.

### AI Features

| Feature | Description |
|---|---|
| **Channel Summary** | Summarize the last 50 or 100 messages in a channel |
| **Thread Summary** | Summarize all replies in a thread |
| **Focus Catch-Up** | AI summary of messages missed during a focus session |
| **Morning Digest** | AI-generated daily briefing of overnight activity |

### Morning Digest

- Auto-triggers when user returns after 4+ hours of absence
- Summarizes activity across all channels the user belongs to
- Highlights urgent items, mentions, and key discussions
- Presented in a dedicated modal dialog
- Falls back to a simple activity list if AI is unavailable

---

## 16. Voice & Video Huddles

### WebRTC Huddles

Lightweight audio/video calls that live inside channels, similar to Slack Huddles or Discord voice channels.

### Huddle Features

| Feature | Description |
|---|---|
| **Join/Leave** | Click to join a huddle in any channel |
| **Audio** | Full duplex audio via WebRTC |
| **Video** | Camera toggle with local/remote video tiles |
| **Screen Sharing** | Share your screen with other participants |
| **Participant List** | See who's in the huddle |
| **Participant Count** | Badge shows number of active participants |
| **Mute Toggle** | Mute/unmute microphone |
| **Camera Toggle** | Enable/disable camera |

### Signaling Protocol

WebRTC signaling is handled via WebSocket:

| Event | Direction | Purpose |
|---|---|---|
| `huddle.join` | Client → Server | Join a huddle in a channel |
| `huddle.leave` | Client → Server | Leave the huddle |
| `huddle.state` | Server → Client | Current participant list |
| `huddle.participant_joined` | Server → Client | New participant joined |
| `huddle.participant_left` | Server → Client | Participant left |
| `huddle.count` | Server → Client | Updated participant count |
| `huddle.offer` | Peer ↔ Peer | WebRTC SDP offer |
| `huddle.answer` | Peer ↔ Peer | WebRTC SDP answer |
| `huddle.ice` | Peer ↔ Peer | ICE candidate exchange |

### Architecture

- **Topology:** Mesh (peer-to-peer between all participants)
- **State:** In-memory on the server, keyed by `tenantId:channelId`
- **Persistence:** None — huddle state is ephemeral

---

## 17. Polls

### In-Channel Polls

Create interactive polls directly within channel conversations.

### Poll Features

| Feature | Description |
|---|---|
| **Create Poll** | Via API or `/poll` slash command |
| **Options** | 2–10 answer options per poll |
| **Vote** | Click to vote on an option |
| **Unvote** | Click again to remove your vote |
| **Results** | Progress bars with percentage breakdown |
| **Close Poll** | Creator can close voting |

### Slash Command Syntax

```
/poll "What should we name the feature?" "Option A" "Option B" "Option C"
```

### Implementation

- Polls stored as regular messages with `metadata: { type: 'poll', poll_id: '...' }`
- Votes tracked in `poll_votes` table with unique constraint per user per poll
- `PollMessage` component renders interactive poll UI within the message list

---

## 18. Task Management

### Task System

A built-in task management system for tracking action items that emerge from conversations.

### Task Properties

| Field | Description |
|---|---|
| **Title** | Task name |
| **Description** | Detailed task description |
| **Status** | `todo`, `in_progress`, `done` |
| **Priority** | Priority level for sorting |
| **Assignee** | Workspace member responsible |
| **Due Date** | Optional deadline with overdue indicators |
| **Source Message** | Link back to the originating message |

### Task Features

| Feature | Description |
|---|---|
| **Create from Message** | "Create Task" action in message context menu |
| **Standalone Create** | Create tasks directly from the Tasks page |
| **Kanban Board** | Full-page 3-column board (To Do, In Progress, Done) at `/app/tasks` |
| **Drag & Drop** | HTML5 drag-and-drop between Kanban columns |
| **Tasks Panel** | Side panel with filterable task list (My Tasks / All Tasks) |
| **Priority Badges** | Visual priority indicators on task cards |
| **Overdue Indicators** | Highlight tasks past their due date |
| **Mark Complete** | Quick-complete action on tasks |

---

## 19. Workflow Automations

### Automation Engine

A trigger-action workflow system for automating repetitive tasks.

### Trigger Types

| Trigger | Description |
|---|---|
| `message_contains` | Fires when a message contains a specified keyword |
| `message_in_channel` | Fires on any message in a specific channel |
| `user_joins_channel` | Fires when a user joins a channel |
| `reaction_added` | Fires when a specific reaction emoji is added |

### Action Types

| Action | Description |
|---|---|
| `send_message` | Send an automated message to a channel |
| `notify_channel` | Post a notification in a channel |
| `create_task` | Automatically create a task |

### Automation Management

- **Create:** Admin-only creation of automations via UI or API
- **CRUD:** Full create, read, update, delete operations
- **UI:** Automations tab in Workspace Settings with trigger/action type dropdowns and contextual input fields
- **Enable/Disable:** Toggle automations on or off
- **Processing:** Automations evaluated on every incoming message in real-time

---

## 20. Webhooks & Integrations

### Outgoing Webhooks

Send event data to external services when things happen in Pulse.

### Webhook Configuration

| Field | Description |
|---|---|
| **Name** | Human-readable webhook name |
| **URL** | Target endpoint to receive webhook payloads |
| **Events** | Which events trigger the webhook |
| **Secret** | Shared secret for payload signature verification |

### Supported Webhook Events

| Event | Description |
|---|---|
| `message.created` | New message sent |
| `message.updated` | Message edited |
| `message.deleted` | Message deleted |
| `channel.created` | New channel created |
| `channel.updated` | Channel settings changed |
| `member.joined` | User joined workspace |
| `member.left` | User left workspace |
| `reaction.added` | Emoji reaction added |
| `reaction.removed` | Emoji reaction removed |
| `file.uploaded` | File uploaded |

### Webhook Management UI

The Webhooks page at `/app/integrations` provides:
- Create and manage webhook endpoints
- Select which events to subscribe to
- Bot token management for programmatic access
- Test webhook delivery

---

## 21. Analytics & Reporting

### Workspace Analytics

| Metric | Description |
|---|---|
| **Total Members** | Current member count |
| **Total Messages** | All-time message count |
| **Message Trends** | Daily/weekly/monthly message volume |
| **Active Users** | Users with recent activity |

### Channel Analytics

| Metric | Description |
|---|---|
| **Messages Today/Week/Month/Total** | Message volume breakdowns |
| **Most Active Members** | Top contributors with message counts |
| **Peak Hours** | 24-entry array showing activity by hour |
| **Average Response Time** | Mean time between messages (minutes) |

### User Analytics

| Metric | Description |
|---|---|
| **Message Count** | Total messages sent by user |
| **Channel Participation** | Which channels the user is active in |
| **Activity Trends** | User engagement over time |

### Platform Analytics (Super Admin)

| Metric | Description |
|---|---|
| **Cross-Tenant Stats** | Aggregate metrics across all tenants |
| **Growth Trends** | New tenants, users over time |
| **Usage Patterns** | Platform-wide activity metrics |

### Analytics UI

- **Workspace Dashboard:** Full analytics page with charts and trend visualization
- **Channel Analytics Modal:** Per-channel stats with bar charts for active members and peak hours
- **Super Admin Dashboard:** Platform-level KPI dashboards

---

## 22. Audit Logging

### Workspace Audit Log

Tracks administrative and security-relevant actions within a workspace.

| Field | Description |
|---|---|
| **Action** | What happened (e.g., `invite.created`, `channel.create`, `workspace.settings_changed`) |
| **Actor** | User who performed the action |
| **Target** | What was affected |
| **Timestamp** | When it happened |
| **Details** | Additional context data |

### Audit Features

- **Filtering:** Filter by action type, user, and date range
- **Pagination:** Paginated results for large audit trails
- **Admin Only:** Only workspace admins can view audit logs
- **Automatic Logging:** Audit events created automatically for invite creation, channel creation, and settings changes

### Platform Audit Log (Super Admin)

Separate audit trail for platform-level actions:
- Tenant creation and modification
- Email settings changes
- AI provider configuration
- Platform-wide administrative actions

---

## 23. Keyboard Shortcuts & Slash Commands

### Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Cmd+K` / `Ctrl+K` | Open search modal |
| `Cmd+/` / `Ctrl+/` | Show keyboard shortcuts reference |
| `Esc` | Close modals and dismiss pickers |
| `Enter` | Send message |
| `Shift+Enter` | New line in message |
| `↑` (Up Arrow) | Edit your last message |
| `Tab` | Accept autocomplete suggestion |
| `↑` / `↓` | Navigate suggestions and command lists |

### Slash Commands

| Command | Usage | Description |
|---|---|---|
| `/status` | `/status :emoji: text` | Set your status emoji and text |
| `/online` | `/online` | Set presence to online |
| `/away` | `/away` | Set presence to away |
| `/dnd` | `/dnd [duration]` | Set do not disturb |
| `/mute` | `/mute` | Mute the current channel |
| `/unmute` | `/unmute` | Unmute the current channel |
| `/topic` | `/topic text` | Set the channel topic |
| `/remind` | `/remind 30m Check deploy` | Set a reminder (m/h/d) |
| `/shrug` | `/shrug` | Append ¯\\\_(ツ)\_/¯ to your message |
| `/me` | `/me is thinking...` | Send an action message |
| `/shortcuts` | `/shortcuts` | Show keyboard shortcuts modal |
| `/poll` | `/poll "Q" "A" "B"` | Create an interactive poll |

---

## 24. Theming & Branding

### Accent Color Themes

Users can personalize their UI with 6 accent color themes:

| Theme | Color |
|---|---|
| **Indigo** | Default blue-purple accent |
| **Violet** | Purple accent |
| **Rose** | Pink-red accent |
| **Emerald** | Green accent |
| **Amber** | Orange-gold accent |
| **Cyan** | Blue-teal accent |

### Theme Implementation

- **CSS Variables:** Dynamic theming via CSS custom properties on `:root`
- **Tailwind Integration:** `pulse-*` color scale (50–950) using `rgb(var(--pulse-NNN))` syntax
- **Persistence:** Theme choice saved to localStorage
- **Dark Mode:** Always-on dark mode with class-based Tailwind dark: variants
- **Custom Palette:** `dark-*` color scale (50–950) for the dark theme background layers

### Workspace Branding

| Feature | Description |
|---|---|
| **Workspace Name** | Custom name displayed in the rail and headers |
| **Workspace Icon** | Custom icon URL displayed in the workspace rail |
| **Welcome Message** | Custom message shown to new members |

---

## 25. Mobile Responsiveness

### Responsive Layout

Pulse adapts to mobile screens with a purpose-built mobile experience:

| Feature | Description |
|---|---|
| **Bottom Navigation** | Fixed bottom nav bar on mobile (Channels, Messages, Search, Me) |
| **Slide-In Sidebar** | Off-canvas sidebar with overlay backdrop |
| **Hidden Workspace Rail** | Rail hidden on mobile, available via hamburger menu |
| **Safe Area Padding** | Respects device safe areas (notches, home indicators) |
| **Full-Screen Modals** | Modals expand to full screen on small viewports |
| **Touch-Friendly** | Appropriately sized tap targets and spacing |
| **Responsive Grids** | Tailwind breakpoint-based column layouts |

### Breakpoints

| Breakpoint | Behavior |
|---|---|
| **< md (768px)** | Mobile layout: bottom nav, hidden rail, slide-in sidebar |
| **≥ md** | Desktop layout: persistent rail, sidebar, and main panel |

---

## 26. Onboarding

### New User Onboarding

A multi-step wizard guides new users through initial setup:

| Step | Description |
|---|---|
| **Welcome** | Introduction to the workspace |
| **Profile Setup** | Set display name and avatar |
| **Channel Discovery** | Browse and join initial channels |
| **Feature Tour** | Highlights key features |
| **Completion** | Marks onboarding complete, redirects to main app |

### Onboarding Entry Points

- **Onboarding Link:** Admin sends an onboarding URL; new user sets password and enters wizard
- **First Login:** New users are routed to the onboarding wizard on first sign-in
- **Workspace Completion:** `PATCH /workspaces/me/onboarding` marks onboarding as done

---

## 27. Real-Time Engine

### WebSocket Server

| Property | Value |
|---|---|
| **URL** | `/ws?token=<jwt>` or message-based auth |
| **Library** | ws (8.16.0) |
| **Authentication** | JWT token via query param or `auth` message |
| **Heartbeat** | 30-second ping/pong for dead connection detection |
| **Auto-Reconnect** | Client-side exponential backoff (max 30s) |

### Real-Time Events

| Event | Direction | Description |
|---|---|---|
| `connected` | Server → Client | Connection established |
| `authenticated` | Server → Client | Auth confirmed |
| `auth` | Client → Server | Message-based authentication |
| `presence` | Client → Server | Update user presence |
| `presence.update` | Server → Client | Broadcast presence change |
| `typing` | Client → Server | User is typing |
| `typing.start` | Server → Client | Broadcast typing indicator |
| `message.read` | Client → Server | Mark messages as read |
| `message.created` | Server → Client | New message in channel |
| `message.updated` | Server → Client | Message edited |
| `message.deleted` | Server → Client | Message deleted |
| `message.link_previews` | Server → Client | Link preview metadata loaded |
| `reaction.added` | Server → Client | Reaction added to message |
| `reaction.removed` | Server → Client | Reaction removed |
| `channel.created` | Server → Client | New channel created |
| `channel.updated` | Server → Client | Channel settings changed |
| `huddle.*` | Bidirectional | WebRTC signaling (see Huddles section) |

### Client Architecture

- Event-based pub/sub system on the frontend
- Optimistic updates for message sending
- 4-second typing indicator timeout
- Automatic reconnection with exponential backoff

---

## 28. Database Schema

### Tables Overview

| Category | Tables |
|---|---|
| **Platform** | `platform_settings`, `email_settings`, `ai_providers` |
| **Tenants & Users** | `tenants`, `users`, `refresh_tokens` |
| **Workspaces** | `workspaces`, `workspace_members`, `workspace_invites` |
| **Channels** | `channels`, `channel_members`, `channel_bookmarks`, `channel_sections`, `channel_section_items` |
| **Messages** | `messages`, `message_edits`, `message_embeddings`, `reactions`, `dm_read_receipts`, `thread_reads` |
| **Scheduling** | `scheduled_messages`, `reminders` |
| **Files** | `files` |
| **Notifications** | `notifications` |
| **Features** | `polls`, `poll_votes`, `tasks`, `automations`, `custom_emojis`, `saved_messages` |
| **Integrations** | `webhooks` |
| **Analytics** | `focus_sessions` |
| **Audit** | `audit_logs`, `workspace_audit_log` |

### Key Performance Indexes

| Index | Table | Columns |
|---|---|---|
| `idx_users_tenant` | users | tenant_id |
| `idx_users_email` | users | email |
| `idx_messages_channel_time` | messages | channel_id, created_at |
| `idx_messages_thread` | messages | thread_id |
| `idx_messages_tenant` | messages | tenant_id |
| `idx_notifications_user` | notifications | user_id |
| `idx_audit_tenant` | audit_logs | tenant_id |

### Extensions

- `uuid-ossp` — UUID generation (`uuid_generate_v4()`)
- `pgcrypto` — Cryptographic functions
- `vector` (pgvector 0.6.0) — Vector similarity search for semantic search embeddings

---

## 29. API Reference Summary

### Endpoint Groups

| Group | Base Path | Auth Required | Endpoints |
|---|---|---|---|
| **Auth** | `/api/auth` | No (login), Yes (others) | 8 |
| **TOTP** | `/api/auth/totp` | Yes | 4 |
| **Workspaces** | `/api/workspaces` | Yes | 4 |
| **Invites** | `/api/workspaces/:id/invites` | Yes (admin) | 3 |
| **Join** | `/api/join/:token` | Mixed | 2 |
| **Channels** | `/api/channels` | Yes | 8 |
| **Bookmarks** | `/api/channels/:id/bookmarks` | Yes | 3 |
| **Sections** | `/api/workspaces/:id/sections` | Yes | 5 |
| **Messages** | `/api/messages` | Yes | 10 |
| **Scheduled** | `/api/messages/scheduled` | Yes | 3 |
| **Reminders** | `/api/messages/reminders` | Yes | 3 |
| **Drafts** | `/api/messages/drafts` | Yes | 3 |
| **Saved** | `/api/messages/saved` | Yes | 2 |
| **Summarize** | `/api/messages` | Yes | 2 |
| **Users** | `/api/users` | Yes | 3 |
| **Notifications** | `/api/notifications` | Yes | 5 |
| **Files** | `/api/files` | Yes | 4 |
| **Search** | `/api/search` | Yes | 3 |
| **Focus** | `/api/focus` | Yes | 5 |
| **Digest** | `/api/digest` | Yes | 1 |
| **Polls** | `/api/polls` | Yes | 4 |
| **Tasks** | `/api/tasks` | Yes | 6 |
| **Automations** | `/api/automations` | Yes (admin) | 4 |
| **Webhooks** | `/api/webhooks` | Yes | 4 |
| **Emojis** | `/api/emojis` | Yes | 3 |
| **Analytics** | `/api/analytics` | Yes | 3 |
| **Audit** | `/api/audit` | Yes (admin) | 2 |
| **Health** | `/health` | No | 2 |
| **Super Admin** | `/api/super-admin/*` | Super Admin | 14 |
| **API Docs** | `/api/docs` | No | 2 |

**Total: ~115+ API endpoints**

---

## 30. API Documentation (Swagger)

### Interactive API Docs

Pulse provides a full interactive API documentation portal powered by Swagger UI.

| Endpoint | Description |
|---|---|
| `GET /api/docs` | Swagger UI — interactive API explorer with "Try it out" for every endpoint |
| `GET /api/docs/openapi.json` | Raw OpenAPI 3.0.3 spec (for Postman, code generators, CI validation) |

### OpenAPI Spec Coverage

| Metric | Value |
|---|---|
| **Documented Paths** | 109 |
| **Tags (Feature Groups)** | 31 |
| **Reusable Schemas** | 16 |
| **Security Schemes** | 2 (bearerAuth for users, superAdminAuth for super admin) |

### Features

- **Persist Authorization:** Bearer tokens are saved across page reloads (`persistAuthorization: true`)
- **Grouped by Feature:** Endpoints organized by tag (Auth, Channels, Messages, Search, Tasks, etc.)
- **Full Request/Response Docs:** Request bodies, query params, path params, and response shapes documented for every endpoint
- **Postman Compatible:** Import the OpenAPI JSON directly into Postman or any API client
- **Code Generation:** Use the spec with OpenAPI code generators for client SDKs

---

## 31. Deployment & Infrastructure

### Development Setup

```bash
# Start both backend and frontend
./start.sh

# Or start individually:
cd backend && npm run dev     # Starts on port 9900
cd frontend && npm run dev    # Starts on port 9901
```

### Environment Variables

| Variable | Description | Default |
|---|---|---|
| `DATABASE_HOST` | PostgreSQL host | `/var/run/postgresql` |
| `DATABASE_USER` | Database user | `agentai` |
| `DATABASE_NAME` | Database name | `pulse_db` |
| `REDIS_URL` | Redis connection URL | `redis://localhost:6379` |
| `JWT_SECRET` | JWT signing secret | (set in .env) |
| `JWT_REFRESH_SECRET` | Refresh token secret | (set in .env) |
| `JWT_EXPIRES_IN` | Access token TTL | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token TTL | `30d` |
| `SUPER_ADMIN_PASSPHRASE` | Super admin login passphrase | (set in .env) |
| `PORT` | Backend API port | `9900` |
| `FRONTEND_URL` | Frontend URL for CORS | `http://localhost:9901` |
| `UPLOAD_DIR` | File upload storage path | `./uploads` |
| `MAX_FILE_SIZE` | Max upload size (bytes) | `104857600` |
| `VITE_TENOR_API_KEY` | Tenor GIF API key | (optional) |

### Health Checks

| Endpoint | Description |
|---|---|
| `GET /health` | Basic liveness check |
| `GET /health/detailed` | Full health with PostgreSQL and Redis latency measurements |

### Background Processes

| Process | Interval | Description |
|---|---|---|
| Scheduled Message Processor | 30 seconds | Sends messages that have reached their scheduled time |
| Reminder Processor | 30 seconds | Delivers reminders that have reached their trigger time |
| WebSocket Heartbeat | 30 seconds | Pings clients and terminates dead connections |
| Embedding Generation | Per message | Fire-and-forget vector embedding on message create/edit |
| Embedding Backfill | On demand | Admin-triggered batch processing of existing messages (50 at a time) |
| Database Index Ensurer | On startup | Creates performance indexes if they don't exist |
| Embeddings Table Init | On startup | Creates pgvector extension, message_embeddings table, and HNSW index |

### Build & Production

```bash
# Backend
cd backend && npm run build   # TypeScript → dist/
cd backend && npm start        # Run compiled JS

# Frontend
cd frontend && npm run build   # Vite production build
cd frontend && npm run preview # Preview production build on port 9901
```

---

## Appendix: Feature Comparison with Slack

| Feature | Slack | Pulse |
|---|---|---|
| Channels (public/private/DM) | Yes | Yes |
| Threads | Yes | Yes (with inline previews) |
| Emoji Reactions | Yes | Yes (with attribution tooltips) |
| File Sharing | Yes | Yes (50MB, multi-type) |
| Voice/Video | Huddles (paid) | Huddles (all tiers) |
| Screen Sharing | Yes (paid) | Yes |
| Search | Basic (free) / Advanced (paid) | Full-text + AI semantic search with vector embeddings (all tiers) |
| Slash Commands | Yes | Yes (12 built-in) |
| Keyboard Shortcuts | Yes | Yes |
| Custom Emoji | Yes | Yes |
| GIF Picker | Giphy | Tenor |
| Message Scheduling | Yes | Yes |
| Reminders | Yes | Yes |
| Bookmarks | Channel bookmarks | Yes |
| Pinned Messages | Yes | Yes |
| Focus Mode | Status only | Full focus mode with AI catch-up |
| AI Summaries | Paid add-on | Built-in (multi-provider) |
| Morning Digest | No | Yes (AI-powered) |
| Notification Priority | No | Yes (urgent/normal/low triage) |
| Quiet Hours / DND | Basic DND | Scheduled quiet hours |
| Read Receipts (DM) | No | Yes |
| Status Auto-Expiry | Limited | Yes (5 duration options) |
| Tasks / Kanban | No (third-party) | Built-in Kanban board |
| Polls | No (third-party) | Built-in |
| Workflow Automations | Workflow Builder (paid) | Built-in (all tiers) |
| Channel Analytics | No | Yes |
| Audit Log | Paid (Enterprise) | Built-in |
| Webhooks | Yes | Yes |
| 2FA/TOTP | Yes (Enterprise) | Built-in (all tiers) |
| Custom Themes | Limited | 6 accent themes |
| Voice Messages | No | Yes |
| Message-to-Task | No | Yes |
| Workspace Invites | Yes | Yes (with expiry, max uses) |
| Onboarding Wizard | Basic | Multi-step guided wizard |
| Mobile Responsive | Native app | Responsive web app |
| Interactive API Docs | No | Yes (Swagger UI + OpenAPI 3.0.3 spec) |
| Self-Hostable | No | Yes |

---

*This document reflects the current state of all implemented features across 11 development phases.*
