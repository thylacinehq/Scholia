#!/usr/bin/env python3
"""Generate Pulse Product Documentation as DOCX."""

from docx import Document
from docx.shared import Inches, Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.style import WD_STYLE_TYPE
import datetime

doc = Document()

# --- Styles ---
style = doc.styles['Normal']
font = style.font
font.name = 'Calibri'
font.size = Pt(11)
font.color.rgb = RGBColor(0x2D, 0x2D, 0x2D)

for level in range(1, 4):
    heading_style = doc.styles[f'Heading {level}']
    heading_style.font.color.rgb = RGBColor(0x1E, 0x1B, 0x4B)
    heading_style.font.name = 'Calibri'

# --- Cover Page ---
for _ in range(6):
    doc.add_paragraph('')

title = doc.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = title.add_run('PULSE')
run.font.size = Pt(48)
run.font.color.rgb = RGBColor(0x63, 0x66, 0xF1)
run.bold = True

subtitle = doc.add_paragraph()
subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = subtitle.add_run('Intelligent Team Communication Platform')
run.font.size = Pt(20)
run.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)

doc.add_paragraph('')

tagline = doc.add_paragraph()
tagline.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = tagline.add_run('Product Documentation & Feature Guide')
run.font.size = Pt(14)
run.font.color.rgb = RGBColor(0x9C, 0xA3, 0xAF)

doc.add_paragraph('')
doc.add_paragraph('')

info = doc.add_paragraph()
info.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = info.add_run(f'Version 1.0  |  {datetime.date.today().strftime("%B %Y")}')
run.font.size = Pt(11)
run.font.color.rgb = RGBColor(0x9C, 0xA3, 0xAF)

doc.add_paragraph('')
conf = doc.add_paragraph()
conf.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = conf.add_run('CONFIDENTIAL')
run.font.size = Pt(10)
run.font.color.rgb = RGBColor(0xDC, 0x26, 0x26)
run.bold = True

doc.add_page_break()

# --- Table of Contents ---
doc.add_heading('Table of Contents', level=1)

toc_items = [
    ('1.', 'Executive Summary'),
    ('2.', 'Product Overview'),
    ('3.', 'Core Features'),
    ('  3.1', 'Real-Time Messaging'),
    ('  3.2', 'Channels & Direct Messages'),
    ('  3.3', 'Threads & Conversations'),
    ('  3.4', 'File Sharing & Media'),
    ('  3.5', 'Search'),
    ('4.', 'AI-Powered Intelligence'),
    ('  4.1', 'Smart Notifications & Focus Mode'),
    ('  4.2', 'AI Channel Summaries'),
    ('  4.3', 'Semantic Search'),
    ('5.', 'Collaboration Features'),
    ('  5.1', 'Polls & Voting'),
    ('  5.2', 'Message Forwarding'),
    ('  5.3', 'Saved Items & Bookmarks'),
    ('  5.4', 'Pinned Messages'),
    ('  5.5', 'Scheduled Messages'),
    ('6.', 'Audio & Video'),
    ('  6.1', 'Huddles (Voice/Video Calls)'),
    ('  6.2', 'Screen Sharing'),
    ('  6.3', 'Voice Messages'),
    ('7.', 'Rich Communication'),
    ('  7.1', 'Markdown & Code Blocks'),
    ('  7.2', 'Emoji & Reactions'),
    ('  7.3', 'Custom Workspace Emoji'),
    ('  7.4', 'GIF Support'),
    ('  7.5', 'Link Previews'),
    ('  7.6', '@Mentions'),
    ('8.', 'Workspace Management'),
    ('  8.1', 'Multi-Tenant Architecture'),
    ('  8.2', 'User Roles & Permissions'),
    ('  8.3', 'Invite System'),
    ('  8.4', 'Workspace Branding'),
    ('  8.5', 'Onboarding Wizard'),
    ('9.', 'Enterprise & Security'),
    ('  9.1', 'Two-Factor Authentication (TOTP)'),
    ('  9.2', 'JWT Token Security'),
    ('  9.3', 'Webhooks & Bot API'),
    ('  9.4', 'Super Admin Portal'),
    ('10.', 'User Experience'),
    ('  10.1', 'Theming & Customization'),
    ('  10.2', 'Keyboard Shortcuts'),
    ('  10.3', 'Mobile-Responsive Layout'),
    ('  10.4', 'Slash Commands'),
    ('11.', 'Technical Architecture'),
    ('12.', 'Deployment & Infrastructure'),
    ('13.', 'Roadmap'),
    ('14.', 'Pricing & Plans'),
]

for num, item in toc_items:
    p = doc.add_paragraph()
    if num.strip().endswith('.') and not num.startswith(' '):
        run = p.add_run(f'{num} {item}')
        run.bold = True
        run.font.size = Pt(11)
    else:
        run = p.add_run(f'    {num}  {item}')
        run.font.size = Pt(10)
        run.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.space_before = Pt(0)

doc.add_page_break()

# =====================================================
# SECTION 1: Executive Summary
# =====================================================
doc.add_heading('1. Executive Summary', level=1)

doc.add_paragraph(
    'Pulse is a next-generation team communication platform designed for organizations that value deep work, '
    'clear thinking, and intelligent collaboration. Built from the ground up as a modern alternative to legacy '
    'messaging tools, Pulse combines real-time messaging with AI-powered intelligence to help teams communicate '
    'more effectively while reducing information overload.'
)

doc.add_paragraph(
    'Unlike conventional chat applications that contribute to constant interruption, Pulse is engineered around '
    'the principle that great communication should enhance focus, not destroy it. Our AI-powered Focus Mode, '
    'smart notification filtering, and channel summarization features ensure your team stays informed without '
    'being overwhelmed.'
)

doc.add_heading('Key Differentiators', level=2)

differentiators = [
    ('AI-Powered Focus Mode', 'Pause notifications and let AI catch you up on what you missed, intelligently summarizing conversations so you can context-switch without anxiety.'),
    ('Multi-Tenant Architecture', 'True workspace isolation with dedicated data separation per tenant. Each organization operates in a completely isolated environment.'),
    ('Real-Time Everything', 'WebSocket-powered real-time messaging, presence indicators, typing notifications, and live collaboration — with sub-500ms delivery.'),
    ('Built-In Audio/Video', 'Native WebRTC huddles with screen sharing — no third-party integrations needed. Start a call directly from any channel.'),
    ('Enterprise-Grade Security', 'Two-factor authentication (TOTP), JWT with rotating refresh tokens, role-based access control, and comprehensive audit capabilities.'),
    ('Developer-First Integration', 'Full webhook and bot API for custom integrations. Automate workflows, post from CI/CD pipelines, and build custom bots.'),
]

for title, desc in differentiators:
    p = doc.add_paragraph()
    run = p.add_run(f'{title}: ')
    run.bold = True
    p.add_run(desc)

doc.add_paragraph('')

# Key metrics table
doc.add_heading('Platform at a Glance', level=2)
table = doc.add_table(rows=1, cols=3)
table.style = 'Light Grid Accent 1'
table.alignment = WD_TABLE_ALIGNMENT.CENTER
hdr_cells = table.rows[0].cells
hdr_cells[0].text = 'Metric'
hdr_cells[1].text = 'Value'
hdr_cells[2].text = 'Notes'

metrics = [
    ('API Endpoints', '125+', 'RESTful, fully documented'),
    ('Frontend Components', '30+', 'React 18, TypeScript'),
    ('Database Tables', '31', 'PostgreSQL, fully relational'),
    ('Real-Time Protocol', 'WebSocket', 'Sub-500ms message delivery'),
    ('Audio/Video', 'WebRTC Mesh', 'Peer-to-peer, encrypted'),
    ('AI Integration', 'Multi-Provider', 'Anthropic, Google, OpenAI'),
    ('Authentication', 'JWT + TOTP', '15m access / 30d refresh tokens'),
    ('File Support', 'All formats', 'Images, docs, audio, video'),
]

for metric, val, note in metrics:
    row = table.add_row().cells
    row[0].text = metric
    row[1].text = val
    row[2].text = note

doc.add_page_break()

# =====================================================
# SECTION 2: Product Overview
# =====================================================
doc.add_heading('2. Product Overview', level=1)

doc.add_paragraph(
    'Pulse is a complete, self-hosted team communication solution that provides:'
)

overview_items = [
    'Instant messaging with rich formatting, threads, reactions, and file sharing',
    'Organized channels (public, private, and direct messages) for structured communication',
    'AI-powered features including focus mode with catch-up summaries, channel summarization, and smart search',
    'Built-in audio/video calling with screen sharing via WebRTC',
    'Enterprise workspace management with multi-tenant isolation',
    'Comprehensive integration API with webhooks and bot tokens',
    'Full administrative control through a super admin portal',
    'Mobile-responsive design that works seamlessly across devices',
]

for item in overview_items:
    doc.add_paragraph(item, style='List Bullet')

doc.add_paragraph('')
doc.add_paragraph(
    'The platform is designed for teams ranging from small startups to large enterprises, '
    'with a scalable architecture that supports thousands of concurrent users per workspace.'
)

doc.add_heading('Target Audience', level=2)

audiences = [
    ('Engineering Teams', 'Code sharing with syntax highlighting, CI/CD bot integrations, thread-based code reviews.'),
    ('Product Teams', 'Polls for decision-making, pinned messages for specs, channel summaries for async standups.'),
    ('Remote Organizations', 'Focus mode for deep work, AI catch-up for timezone differences, huddles for quick syncs.'),
    ('Regulated Industries', 'Self-hosted deployment, TOTP 2FA, role-based access, audit trail, data isolation.'),
]

for audience, desc in audiences:
    p = doc.add_paragraph()
    run = p.add_run(f'{audience} — ')
    run.bold = True
    p.add_run(desc)

doc.add_page_break()

# =====================================================
# SECTION 3: Core Features
# =====================================================
doc.add_heading('3. Core Features', level=1)

# 3.1 Real-Time Messaging
doc.add_heading('3.1 Real-Time Messaging', level=2)
doc.add_paragraph(
    'At the heart of Pulse is a WebSocket-powered real-time messaging engine that delivers messages '
    'with sub-500ms latency. Messages are persisted to PostgreSQL for durability and delivered via '
    'WebSocket for instant updates across all connected clients.'
)

messaging_features = [
    'Instant message delivery across all connected devices',
    'Message editing with edit history tracking',
    'Message deletion with "message deleted" placeholder',
    'Reply in thread to keep conversations organized',
    'Emoji reactions on any message (full emoji picker with 500+ emoji)',
    'Message forwarding across channels with optional notes',
    'Rich text formatting with Markdown support',
    'Code blocks with syntax highlighting for 50+ programming languages',
]
for f in messaging_features:
    doc.add_paragraph(f, style='List Bullet')

# 3.2 Channels & DMs
doc.add_heading('3.2 Channels & Direct Messages', level=2)
doc.add_paragraph(
    'Pulse organizes communication into channels and direct messages, giving teams the flexibility '
    'to structure conversations around topics, projects, or teams.'
)

channel_types = [
    ('Public Channels', 'Open to all workspace members. Ideal for company-wide announcements, team discussions, and topic-based conversations. Anyone can browse and join.'),
    ('Private Channels', 'Invitation-only channels for sensitive discussions, HR matters, or project-specific work. Only members can see messages and membership.'),
    ('Direct Messages', 'One-on-one conversations between two users. Private, encrypted, and perfect for quick questions or personal discussions.'),
]

for ctype, desc in channel_types:
    p = doc.add_paragraph()
    run = p.add_run(f'{ctype}: ')
    run.bold = True
    p.add_run(desc)

doc.add_paragraph('')
doc.add_paragraph('Additional channel features include:')
channel_extras = [
    'Channel descriptions and purpose statements',
    'Channel sections for organizing your sidebar',
    'Drag-and-drop channel reordering within sections',
    'Collapsible section groups',
    'Channel browser for discovering public channels',
    'Unread indicators and mention badges',
]
for f in channel_extras:
    doc.add_paragraph(f, style='List Bullet')

# 3.3 Threads
doc.add_heading('3.3 Threads & Conversations', level=2)
doc.add_paragraph(
    'Threads allow focused, contextual discussions without cluttering the main channel. '
    'Reply to any message to start a threaded conversation. Thread participants receive '
    'notifications for new replies, and threads appear in a dedicated panel accessible '
    'from the workspace rail.'
)

thread_features = [
    'Reply to any message to start a thread',
    'Thread reply count visible on the parent message',
    'Dedicated Threads panel showing all active threads across channels',
    'Unread indicators for threads with new replies',
    'Thread summaries powered by AI',
]
for f in thread_features:
    doc.add_paragraph(f, style='List Bullet')

# 3.4 File Sharing
doc.add_heading('3.4 File Sharing & Media', level=2)
doc.add_paragraph(
    'Share files of any type directly within conversations. Pulse provides rich previews for '
    'common file types and secure storage for all uploads.'
)

file_features = [
    'Drag-and-drop or click-to-upload file sharing',
    'Inline image previews with lightbox viewer',
    'Audio file playback with custom player (play/pause, scrubber, duration)',
    'Video previews with native player controls',
    'PDF document previews',
    'File download for all attachment types',
    'Support for all common file formats',
]
for f in file_features:
    doc.add_paragraph(f, style='List Bullet')

# 3.5 Search
doc.add_heading('3.5 Search', level=2)
doc.add_paragraph(
    'Find any message, file, or conversation instantly with Pulse\'s powerful search engine. '
    'Accessible via the Command+K keyboard shortcut for maximum productivity.'
)

search_features = [
    'Full-text search across all messages with instant results',
    'Filter by sender (from:username)',
    'Filter by channel (in:#channel)',
    'Date range filtering (before/after dates)',
    'Search result highlighting with context preview',
    'Jump to message in original channel from search results',
    'Keyboard shortcut: ⌘K / Ctrl+K for instant access',
]
for f in search_features:
    doc.add_paragraph(f, style='List Bullet')

doc.add_page_break()

# =====================================================
# SECTION 4: AI-Powered Intelligence
# =====================================================
doc.add_heading('4. AI-Powered Intelligence', level=1)

doc.add_paragraph(
    'Pulse integrates AI at its core to help teams work smarter, not harder. Our AI features are designed '
    'to reduce information overload and help team members stay focused while remaining informed.'
)

doc.add_heading('Supported AI Providers', level=3)
doc.add_paragraph(
    'Pulse supports multiple AI providers through a unified interface, configured via the Super Admin portal:'
)
ai_providers = [
    'Anthropic (Claude) — Recommended for best quality summaries',
    'Google (Gemini) — Alternative provider with competitive quality',
    'OpenAI-compatible endpoints — Self-hosted LLM support',
]
for p_text in ai_providers:
    doc.add_paragraph(p_text, style='List Bullet')

# 4.1 Focus Mode
doc.add_heading('4.1 Smart Notifications & Focus Mode', level=2)
doc.add_paragraph(
    'Focus Mode is Pulse\'s signature feature. When activated, it pauses all non-critical notifications '
    'and tracks messages you would have received. When you\'re ready to return, the AI generates an '
    'intelligent summary of everything you missed — organized by channel, prioritized by relevance, '
    'and highlighting action items and @mentions.'
)

focus_features = [
    'One-click activation from the workspace rail',
    'Configurable duration (30 minutes to 8 hours)',
    'Visual indicator showing focus mode is active',
    'AI-generated catch-up summary when focus mode ends',
    'Summary includes: key discussions, decisions made, action items, and direct mentions',
    'Priority-based filtering: urgent messages still come through',
]
for f in focus_features:
    doc.add_paragraph(f, style='List Bullet')

# 4.2 Channel Summaries
doc.add_heading('4.2 AI Channel Summaries', level=2)
doc.add_paragraph(
    'Generate instant summaries of channel activity. Perfect for catching up after being away, '
    'reviewing long discussions, or creating meeting notes from channel conversations.'
)

summary_features = [
    'Summarize last 50 or 100 messages in any channel',
    'Thread-level summaries for long discussion threads',
    'Accessible via the sparkle button (✨) in the channel header',
    'Summaries include key topics, decisions, and action items',
    'Copy-to-clipboard for sharing in other contexts',
]
for f in summary_features:
    doc.add_paragraph(f, style='List Bullet')

# 4.3 Semantic Search
doc.add_heading('4.3 Semantic Search', level=2)
doc.add_paragraph(
    'Beyond keyword matching, Pulse\'s search understands context and meaning, helping you find '
    'relevant messages even when you don\'t remember the exact words used.'
)

doc.add_page_break()

# =====================================================
# SECTION 5: Collaboration Features
# =====================================================
doc.add_heading('5. Collaboration Features', level=1)

# 5.1 Polls
doc.add_heading('5.1 Polls & Voting', level=2)
doc.add_paragraph(
    'Create polls directly in any channel to gather team input on decisions. Polls render as interactive '
    'message cards with real-time vote counts and progress bars.'
)
poll_features = [
    'Create polls via /poll slash command or message input',
    'Multiple choice options with visual progress bars',
    'Real-time vote count updates',
    'Vote and unvote with single click',
    'Percentage-based results display',
    'Close polls when voting is complete',
]
for f in poll_features:
    doc.add_paragraph(f, style='List Bullet')

# 5.2 Message Forwarding
doc.add_heading('5.2 Message Forwarding', level=2)
doc.add_paragraph(
    'Forward any message to another channel with an optional note. The forwarded message appears '
    'as a quoted block with attribution to the original author, making cross-channel information '
    'sharing seamless.'
)

# 5.3 Saved Items
doc.add_heading('5.3 Saved Items & Bookmarks', level=2)
doc.add_paragraph(
    'Bookmark important messages for quick reference later. Access all saved items from the '
    'dedicated panel in the workspace rail. Each saved item shows the original message content, '
    'author, channel, and timestamp, with options to jump to the original message or unsave.'
)

# 5.4 Pinned Messages
doc.add_heading('5.4 Pinned Messages', level=2)
doc.add_paragraph(
    'Pin important messages to the top of any channel. Pinned messages are visible to all channel '
    'members and serve as persistent reference points for key information, decisions, or resources.'
)

# 5.5 Scheduled Messages
doc.add_heading('5.5 Scheduled Messages', level=2)
doc.add_paragraph(
    'Compose messages now and schedule them for delivery at a future time. Perfect for sending '
    'announcements at the right moment or respecting teammates\' timezone and working hours.'
)

doc.add_page_break()

# =====================================================
# SECTION 6: Audio & Video
# =====================================================
doc.add_heading('6. Audio & Video', level=1)

doc.add_heading('6.1 Huddles (Voice/Video Calls)', level=2)
doc.add_paragraph(
    'Start audio or video huddles directly from any channel. Built on WebRTC mesh architecture '
    'for peer-to-peer encrypted communication with no relay servers required for small groups.'
)

huddle_features = [
    'One-click huddle start from channel header',
    'Audio-only or video calling modes',
    'Mesh topology for low-latency peer-to-peer connections',
    'ICE/SDP signaling for NAT traversal',
    'Join/leave notifications in real-time',
    'Active speaker detection',
]
for f in huddle_features:
    doc.add_paragraph(f, style='List Bullet')

doc.add_heading('6.2 Screen Sharing', level=2)
doc.add_paragraph(
    'Share your entire screen, a specific application window, or a browser tab during huddles. '
    'Perfect for presentations, code reviews, design discussions, and remote pair programming.'
)

doc.add_heading('6.3 Voice Messages', level=2)
doc.add_paragraph(
    'Record and send voice messages directly in any channel or DM. Messages are captured via the '
    'browser\'s MediaRecorder API, uploaded as audio files, and rendered with a custom inline player '
    'featuring play/pause, scrubber, and duration display.'
)

doc.add_page_break()

# =====================================================
# SECTION 7: Rich Communication
# =====================================================
doc.add_heading('7. Rich Communication', level=1)

doc.add_heading('7.1 Markdown & Code Blocks', level=2)
doc.add_paragraph(
    'Pulse supports full Markdown formatting in messages, rendered securely with DOMPurify sanitization:'
)
markdown_features = [
    'Bold, italic, strikethrough text formatting',
    'Ordered and unordered lists',
    'Inline code and multi-line code blocks',
    'Syntax highlighting for 50+ programming languages via highlight.js',
    'Language label badges on code blocks',
    'Blockquotes for referencing other messages',
    'Links with automatic URL detection',
    'Formatting toolbar for visual editing',
]
for f in markdown_features:
    doc.add_paragraph(f, style='List Bullet')

doc.add_heading('7.2 Emoji & Reactions', level=2)
doc.add_paragraph(
    'Express yourself with a comprehensive emoji picker featuring 500+ emoji across 8 categories '
    '(Smileys, People, Animals, Food, Travel, Activities, Objects, Symbols). Recent emoji are '
    'tracked for quick access. React to any message with emoji to acknowledge, agree, or respond '
    'without sending a new message.'
)

doc.add_heading('7.3 Custom Workspace Emoji', level=2)
doc.add_paragraph(
    'Upload custom emoji unique to your workspace. Admins can manage custom emoji through the '
    'Workspace Settings > Branding tab. Custom emoji appear in a dedicated "Workspace" category '
    'at the top of the emoji picker. Supported formats: PNG, GIF, WebP, JPEG (max 512KB).'
)

doc.add_heading('7.4 GIF Support', level=2)
doc.add_paragraph(
    'Search and share GIFs directly in conversations via the integrated Tenor GIF picker. '
    'Browse trending GIFs or search by keyword with a masonry grid preview.'
)

doc.add_heading('7.5 Link Previews', level=2)
doc.add_paragraph(
    'URLs shared in messages are automatically unfurled with rich previews showing the page title, '
    'description, and thumbnail image where available.'
)

doc.add_heading('7.6 @Mentions', level=2)
doc.add_paragraph(
    'Mention team members with @username to notify them directly. Mentioned users receive a '
    'notification even if they have the channel muted. @channel and @here mentions are available '
    'for notifying all channel members.'
)

doc.add_page_break()

# =====================================================
# SECTION 8: Workspace Management
# =====================================================
doc.add_heading('8. Workspace Management', level=1)

doc.add_heading('8.1 Multi-Tenant Architecture', level=2)
doc.add_paragraph(
    'Every workspace in Pulse operates as a completely isolated tenant. Data, users, channels, '
    'and configurations are fully separated at the database level using tenant IDs. This ensures:'
)
mt_features = [
    'Complete data isolation between organizations',
    'Independent workspace configurations and branding',
    'Separate user directories and permissions',
    'Per-workspace custom emoji and settings',
    'Scalable to thousands of independent workspaces on a single deployment',
]
for f in mt_features:
    doc.add_paragraph(f, style='List Bullet')

doc.add_heading('8.2 User Roles & Permissions', level=2)

roles_table = doc.add_table(rows=1, cols=4)
roles_table.style = 'Light Grid Accent 1'
roles_table.alignment = WD_TABLE_ALIGNMENT.CENTER
hdr = roles_table.rows[0].cells
hdr[0].text = 'Role'
hdr[1].text = 'Messaging'
hdr[2].text = 'Channel Management'
hdr[3].text = 'Workspace Admin'

roles_data = [
    ('Owner', 'Full access', 'Create, edit, archive, delete', 'Full admin + billing'),
    ('Admin', 'Full access', 'Create, edit, archive', 'Manage members, settings, integrations'),
    ('Member', 'Full access', 'Join public, create channels', 'View workspace info'),
    ('Guest', 'Limited channels', 'Join invited channels only', 'No admin access'),
]

for role, msg, ch, admin in roles_data:
    row = roles_table.add_row().cells
    row[0].text = role
    row[1].text = msg
    row[2].text = ch
    row[3].text = admin

doc.add_heading('8.3 Invite System', level=2)
doc.add_paragraph('Pulse offers multiple ways to add members to your workspace:')
invite_methods = [
    'Direct invite via email — Admin fills in name, email, and role from the Invite tab in Workspace Settings. The user receives an activation email.',
    'Invite links — Generate shareable join links with configurable expiration (1 day, 7 days, 30 days, or never) and optional usage limits. Perfect for onboarding events or public communities.',
    'Invite link management — View active links, see usage counts, copy to clipboard, or revoke at any time.',
]
for m in invite_methods:
    doc.add_paragraph(m, style='List Bullet')

doc.add_heading('8.4 Workspace Branding', level=2)
doc.add_paragraph(
    'Customize your workspace\'s appearance and identity through the Branding tab in Workspace Settings:'
)
branding_features = [
    'Custom workspace name and icon',
    'Welcome message displayed during new member onboarding',
    'Custom emoji upload and management',
    'Accent color theming (6 built-in themes: Indigo, Violet, Rose, Emerald, Amber, Cyan)',
]
for f in branding_features:
    doc.add_paragraph(f, style='List Bullet')

doc.add_heading('8.5 Onboarding Wizard', level=2)
doc.add_paragraph(
    'New users are guided through a 4-step onboarding wizard that helps them set up their profile, '
    'understand channel types, and learn essential keyboard shortcuts. The wizard includes:'
)
onboarding_steps = [
    'Welcome screen with workspace name and custom welcome message',
    'Profile setup: display name, status emoji, and status text with quick-fill suggestions',
    'Channel overview: explanation of public channels, private channels, and DMs',
    'Getting started tips: keyboard shortcuts and power features',
]
for s in onboarding_steps:
    doc.add_paragraph(s, style='List Bullet')

doc.add_page_break()

# =====================================================
# SECTION 9: Enterprise & Security
# =====================================================
doc.add_heading('9. Enterprise & Security', level=1)

doc.add_heading('9.1 Two-Factor Authentication (TOTP)', level=2)
doc.add_paragraph(
    'Pulse supports industry-standard Time-based One-Time Password (TOTP) two-factor authentication. '
    'Users can enable 2FA from their profile settings:'
)
totp_features = [
    'Setup via QR code scan with any authenticator app (Google Authenticator, Authy, Microsoft Authenticator, etc.)',
    'Manual secret key entry for text-based setup',
    'Verification code required during setup to confirm correct configuration',
    'TOTP challenge displayed at login when 2FA is enabled',
    'Admin-configurable enforcement policies',
    'Disable flow requires current TOTP code for security',
]
for f in totp_features:
    doc.add_paragraph(f, style='List Bullet')

doc.add_heading('9.2 JWT Token Security', level=2)
doc.add_paragraph(
    'Pulse uses a dual-token JWT architecture for secure, stateless authentication:'
)
jwt_features = [
    'Access tokens: 15-minute expiration for short-lived authorization',
    'Refresh tokens: 30-day expiration for seamless re-authentication',
    'Automatic token rotation on refresh',
    'Secure token storage with HTTP-only cookie support',
    'Token revocation on logout and password change',
]
for f in jwt_features:
    doc.add_paragraph(f, style='List Bullet')

doc.add_heading('9.3 Webhooks & Bot API', level=2)
doc.add_paragraph(
    'Integrate Pulse with your existing tools and workflows using the comprehensive API:'
)

doc.add_heading('Outgoing Webhooks', level=3)
doc.add_paragraph(
    'Configure webhooks to receive real-time event notifications in your application. '
    'Events include new messages, reactions, channel updates, and user activity.'
)

doc.add_heading('Bot Tokens', level=3)
doc.add_paragraph(
    'Create bot users that can post messages to channels programmatically. Use cases include:'
)
bot_uses = [
    'CI/CD pipeline notifications (build status, deployments)',
    'Monitoring and alerting (server health, error rates)',
    'Customer support integration (ticket notifications)',
    'Daily standup bots and automated reminders',
    'Custom workflow automation',
]
for u in bot_uses:
    doc.add_paragraph(u, style='List Bullet')

doc.add_heading('9.4 Super Admin Portal', level=2)
doc.add_paragraph(
    'A dedicated administrative portal for platform-level management, separate from workspace-level administration:'
)
admin_features = [
    'Tenant (workspace) management: create, configure, and monitor all workspaces',
    'User management across tenants',
    'AI provider configuration (API keys for Anthropic, Google, OpenAI)',
    'Email/SMTP settings management',
    'Platform-wide analytics and usage metrics',
    'Billing and plan management',
    'System health monitoring',
]
for f in admin_features:
    doc.add_paragraph(f, style='List Bullet')

doc.add_page_break()

# =====================================================
# SECTION 10: User Experience
# =====================================================
doc.add_heading('10. User Experience', level=1)

doc.add_heading('10.1 Theming & Customization', level=2)
doc.add_paragraph(
    'Pulse features a beautiful dark-mode interface with customizable accent colors. Users can choose '
    'from 6 built-in accent themes that persist across sessions:'
)

themes_table = doc.add_table(rows=1, cols=2)
themes_table.style = 'Light Grid Accent 1'
hdr = themes_table.rows[0].cells
hdr[0].text = 'Theme'
hdr[1].text = 'Color Profile'

themes = [
    ('Indigo', 'Deep purple-blue — Default, professional'),
    ('Violet', 'Rich purple — Creative, modern'),
    ('Rose', 'Warm pink-red — Energetic, vibrant'),
    ('Emerald', 'Fresh green — Natural, calming'),
    ('Amber', 'Warm gold — Warm, inviting'),
    ('Cyan', 'Cool blue-green — Technical, clean'),
]

for theme, profile in themes:
    row = themes_table.add_row().cells
    row[0].text = theme
    row[1].text = profile

doc.add_heading('10.2 Keyboard Shortcuts', level=2)
doc.add_paragraph(
    'Power users can navigate Pulse entirely from the keyboard. All shortcuts are discoverable '
    'via the ? key or the keyboard shortcuts modal:'
)

shortcuts_table = doc.add_table(rows=1, cols=2)
shortcuts_table.style = 'Light Grid Accent 1'
hdr = shortcuts_table.rows[0].cells
hdr[0].text = 'Shortcut'
hdr[1].text = 'Action'

shortcuts = [
    ('⌘K / Ctrl+K', 'Open search'),
    ('?', 'Show keyboard shortcuts'),
    ('Escape', 'Close current panel/modal'),
    ('Enter', 'Send message'),
    ('Shift+Enter', 'New line in message'),
    ('⌘B / Ctrl+B', 'Bold selected text'),
    ('⌘I / Ctrl+I', 'Italic selected text'),
]

for shortcut, action in shortcuts:
    row = shortcuts_table.add_row().cells
    row[0].text = shortcut
    row[1].text = action

doc.add_heading('10.3 Mobile-Responsive Layout', level=2)
doc.add_paragraph(
    'Pulse adapts seamlessly to any screen size with a responsive layout:'
)
mobile_features = [
    'Desktop: Full three-column layout (workspace rail + sidebar + main content)',
    'Tablet: Collapsible sidebar with overlay navigation',
    'Mobile: Bottom navigation bar replaces sidebar, swipe gestures for navigation',
    'Touch-optimized controls and tap targets',
    'Responsive message input with adaptive toolbar',
]
for f in mobile_features:
    doc.add_paragraph(f, style='List Bullet')

doc.add_heading('10.4 Slash Commands', level=2)
doc.add_paragraph(
    'Type / in the message input to access 11 built-in slash commands:'
)

commands_table = doc.add_table(rows=1, cols=2)
commands_table.style = 'Light Grid Accent 1'
hdr = commands_table.rows[0].cells
hdr[0].text = 'Command'
hdr[1].text = 'Description'

commands = [
    ('/poll "Q" "O1" "O2"', 'Create an interactive poll'),
    ('/status :emoji: text', 'Set your status'),
    ('/away', 'Set yourself as away'),
    ('/dnd', 'Enable Do Not Disturb'),
    ('/active', 'Set yourself as active'),
    ('/mute', 'Mute current channel'),
    ('/unmute', 'Unmute current channel'),
    ('/invite @user', 'Invite user to channel'),
    ('/topic text', 'Set channel topic'),
    ('/shortcuts', 'Show keyboard shortcuts'),
    ('/clear', 'Clear message input'),
]

for cmd, desc in commands:
    row = commands_table.add_row().cells
    row[0].text = cmd
    row[1].text = desc

doc.add_page_break()

# =====================================================
# SECTION 11: Technical Architecture
# =====================================================
doc.add_heading('11. Technical Architecture', level=1)

doc.add_heading('System Overview', level=2)
doc.add_paragraph(
    'Pulse is built on a modern, scalable technology stack designed for performance, '
    'reliability, and maintainability.'
)

# Architecture table
arch_table = doc.add_table(rows=1, cols=3)
arch_table.style = 'Light Grid Accent 1'
hdr = arch_table.rows[0].cells
hdr[0].text = 'Layer'
hdr[1].text = 'Technology'
hdr[2].text = 'Purpose'

arch_data = [
    ('Frontend', 'React 18 + TypeScript', 'Single-page application with component-based UI'),
    ('Build Tool', 'Vite', 'Fast development server with HMR and optimized production builds'),
    ('Styling', 'Tailwind CSS', 'Utility-first CSS with custom design system (dark mode)'),
    ('State Management', 'Zustand', 'Lightweight, performant client-side state'),
    ('Animations', 'Framer Motion', 'Smooth, physics-based UI animations and transitions'),
    ('Backend', 'Node.js + Express', 'RESTful API server with middleware pipeline'),
    ('Language', 'TypeScript', 'End-to-end type safety across frontend and backend'),
    ('Database', 'PostgreSQL', 'ACID-compliant relational database with full-text search'),
    ('Cache/PubSub', 'Redis', 'In-memory caching and real-time event pub/sub'),
    ('Real-Time', 'WebSocket (ws)', 'Bidirectional communication for messaging and presence'),
    ('Audio/Video', 'WebRTC', 'Peer-to-peer media streaming with ICE/SDP signaling'),
    ('Authentication', 'JWT + bcrypt', 'Stateless auth with secure password hashing'),
    ('2FA', 'TOTP (speakeasy)', 'Time-based one-time passwords via authenticator apps'),
    ('File Storage', 'Local filesystem', 'Uploaded files stored on server (S3-compatible ready)'),
    ('AI Integration', 'Multi-provider', 'Anthropic Claude, Google Gemini, OpenAI-compatible'),
    ('Markdown', 'marked + DOMPurify', 'Safe Markdown rendering with XSS prevention'),
    ('Code Highlighting', 'highlight.js', 'Syntax highlighting for 50+ programming languages'),
]

for layer, tech, purpose in arch_data:
    row = arch_table.add_row().cells
    row[0].text = layer
    row[1].text = tech
    row[2].text = purpose

doc.add_heading('Database Schema', level=2)
doc.add_paragraph('Pulse uses 31 PostgreSQL tables across these functional areas:')

db_areas = [
    ('Core', 'tenants, workspaces, users, sessions'),
    ('Messaging', 'channels, channel_members, messages, message_reads, thread_reads'),
    ('Collaboration', 'reactions, pins, bookmarks, saved_messages, scheduled_messages'),
    ('Polls', 'polls, poll_votes'),
    ('Files', 'files, file_attachments'),
    ('Notifications', 'notifications, notification_preferences'),
    ('Integrations', 'webhooks, webhook_events, bot_tokens'),
    ('Admin', 'workspace_invites, channel_sections, channel_section_items'),
    ('Custom', 'custom_emojis, focus_sessions'),
]
for area, tables in db_areas:
    p = doc.add_paragraph()
    run = p.add_run(f'{area}: ')
    run.bold = True
    p.add_run(tables)

doc.add_page_break()

# =====================================================
# SECTION 12: Deployment & Infrastructure
# =====================================================
doc.add_heading('12. Deployment & Infrastructure', level=1)

doc.add_heading('Self-Hosted Deployment', level=2)
doc.add_paragraph(
    'Pulse is designed for self-hosted deployment, giving organizations complete control over '
    'their data and infrastructure. The application runs on standard Linux servers with minimal '
    'system requirements.'
)

doc.add_heading('System Requirements', level=3)

req_table = doc.add_table(rows=1, cols=2)
req_table.style = 'Light Grid Accent 1'
hdr = req_table.rows[0].cells
hdr[0].text = 'Component'
hdr[1].text = 'Requirement'

reqs = [
    ('Operating System', 'Linux (Ubuntu 22.04+ recommended)'),
    ('Node.js', '18.x or later'),
    ('PostgreSQL', '14.x or later'),
    ('Redis', '7.x or later'),
    ('CPU', '2+ cores (4+ recommended for production)'),
    ('Memory', '4GB minimum (8GB+ recommended)'),
    ('Storage', '20GB+ (depending on file upload volume)'),
    ('Network', 'Ports 9900 (API) and 9901 (Frontend)'),
]
for comp, req in reqs:
    row = req_table.add_row().cells
    row[0].text = comp
    row[1].text = req

doc.add_heading('Architecture Diagram', level=2)

p = doc.add_paragraph()
run = p.add_run(
    '┌───────────────┐      ┌───────────────┐      ┌───────────────┐\n'
    '│   Browser      │ ───> │  Frontend      │ ───> │  Backend API   │\n'
    '│   (React SPA)   │      │  (Vite :9901)  │      │  (Express:9900)│\n'
    '└───────────────┘      └───────────────┘      └─────┬─────────┘\n'
    '                                                      │\n'
    '                         ┌─────────────────────────┼───────────────┐\n'
    '                         │                         │               │\n'
    '                ┌────────┴───────┐ ┌────────┴──────┐ ┌───┴───────────┐\n'
    '                │  PostgreSQL    │ │  Redis         │ │  File Storage  │\n'
    '                │  (Data)        │ │  (Cache/PubSub)│ │  (Uploads)     │\n'
    '                └────────────────┘ └───────────────┘ └───────────────┘\n'
)
run.font.name = 'Courier New'
run.font.size = Pt(8)

doc.add_page_break()

# =====================================================
# SECTION 13: Roadmap
# =====================================================
doc.add_heading('13. Roadmap', level=1)

doc.add_paragraph(
    'Pulse is under active development with a clear roadmap of upcoming features designed to '
    'further enhance team productivity and collaboration.'
)

doc.add_heading('Upcoming Features (Q3 2026)', level=2)

roadmap_items = [
    ('Typing Indicators', 'Real-time "Alice is typing..." indicators in channels and DMs.'),
    ('Reaction Attribution', 'See who reacted with each emoji on hover, with full user lists.'),
    ('Message Edit History', 'Click "edited" to see all previous versions of a message.'),
    ('Read Receipts', '"Seen" indicators in direct messages showing when the recipient has read your message.'),
    ('Status Auto-Expiry', 'Set your status to automatically clear after 30 minutes, 1 hour, or end of day.'),
    ('Admin Audit Log', 'Comprehensive activity log tracking member joins, role changes, channel operations, and login events.'),
]

for feature, desc in roadmap_items:
    p = doc.add_paragraph()
    run = p.add_run(f'{feature}: ')
    run.bold = True
    p.add_run(desc)

doc.add_heading('Future Considerations', level=2)

future_items = [
    'SAML/SSO integration for enterprise identity providers',
    'End-to-end encryption for private channels and DMs',
    'Collaborative canvas / whiteboard for real-time visual collaboration',
    'Advanced analytics dashboard with engagement metrics',
    'Mobile native apps (iOS & Android)',
    'SCIM provisioning for automated user lifecycle management',
    'Message retention policies and compliance tools',
    'API rate limiting and usage analytics',
]
for item in future_items:
    doc.add_paragraph(item, style='List Bullet')

doc.add_page_break()

# =====================================================
# SECTION 14: Pricing & Plans
# =====================================================
doc.add_heading('14. Pricing & Plans', level=1)

doc.add_paragraph(
    'Pulse offers flexible pricing plans designed to scale with your organization:'
)

pricing_table = doc.add_table(rows=1, cols=4)
pricing_table.style = 'Light Grid Accent 1'
pricing_table.alignment = WD_TABLE_ALIGNMENT.CENTER
hdr = pricing_table.rows[0].cells
hdr[0].text = 'Feature'
hdr[1].text = 'Free'
hdr[2].text = 'Pro'
hdr[3].text = 'Enterprise'

pricing_features = [
    ('Users', 'Up to 10', 'Unlimited', 'Unlimited'),
    ('Message History', '10,000 messages', 'Unlimited', 'Unlimited'),
    ('File Storage', '5 GB', '50 GB', 'Unlimited'),
    ('Channels', 'Unlimited', 'Unlimited', 'Unlimited'),
    ('Audio/Video Huddles', 'Up to 4 people', 'Up to 25 people', 'Up to 100 people'),
    ('Screen Sharing', 'Yes', 'Yes', 'Yes'),
    ('AI Features', 'Basic', 'Full', 'Full + Custom Models'),
    ('Custom Emoji', '10', 'Unlimited', 'Unlimited'),
    ('2FA / TOTP', 'Yes', 'Yes', 'Yes'),
    ('Webhooks & Bots', '5', 'Unlimited', 'Unlimited'),
    ('Guest Access', 'No', 'Yes', 'Yes'),
    ('Admin Audit Log', 'No', 'Yes', 'Yes'),
    ('SSO / SAML', 'No', 'No', 'Yes'),
    ('Priority Support', 'Community', 'Email', '24/7 Dedicated'),
    ('SLA', 'None', '99.9%', '99.99%'),
    ('Deployment', 'Cloud', 'Cloud or Self-hosted', 'Self-hosted / VPC'),
]

for feature, free, pro, ent in pricing_features:
    row = pricing_table.add_row().cells
    row[0].text = feature
    row[1].text = free
    row[2].text = pro
    row[3].text = ent

doc.add_paragraph('')
doc.add_paragraph(
    'Contact our sales team for custom pricing, volume discounts, and enterprise deployment options.'
)

doc.add_page_break()

# --- Back Cover / Contact ---
for _ in range(8):
    doc.add_paragraph('')

title = doc.add_paragraph()
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = title.add_run('PULSE')
run.font.size = Pt(36)
run.font.color.rgb = RGBColor(0x63, 0x66, 0xF1)
run.bold = True

tagline = doc.add_paragraph()
tagline.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = tagline.add_run('Intelligent Team Communication')
run.font.size = Pt(16)
run.font.color.rgb = RGBColor(0x6B, 0x72, 0x80)

doc.add_paragraph('')

contact = doc.add_paragraph()
contact.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = contact.add_run('For inquiries, demos, and custom deployments:')
run.font.size = Pt(11)
run.font.color.rgb = RGBColor(0x9C, 0xA3, 0xAF)

email_p = doc.add_paragraph()
email_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = email_p.add_run('sales@pulse.app')
run.font.size = Pt(14)
run.font.color.rgb = RGBColor(0x63, 0x66, 0xF1)
run.bold = True

doc.add_paragraph('')
footer = doc.add_paragraph()
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = footer.add_run(f'© {datetime.date.today().year} Pulse Technologies. All rights reserved.')
run.font.size = Pt(9)
run.font.color.rgb = RGBColor(0x9C, 0xA3, 0xAF)

conf2 = doc.add_paragraph()
conf2.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = conf2.add_run('This document contains confidential and proprietary information.')
run.font.size = Pt(8)
run.font.color.rgb = RGBColor(0xBE, 0xBE, 0xBE)

# --- Save ---
output_path = '/home/agentai/projects/pulse/docs/Pulse_Product_Documentation.docx'
doc.save(output_path)
print(f'Document saved to: {output_path}')
