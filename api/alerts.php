<?php
/* ==========================================================================
   Mercy Seat Chapel — phone alert choices (runs on SiteGround)
   alerts.html ("This phone" card, main.js initAlerts) sends JSON here:
     { "action": "subscribe" | "update" | "unsubscribe", "subscription": {...}, "topics": ["live", ...] }

   What is saved, per device: the browser's alert address (endpoint) and its two
   encryption codes, the chosen alert types and the date. No name, email, phone
   number or IP address.

   Where: OUTSIDE the public website folder, in  <site folder>/msc-alerts/subscriptions.json
   (one level above public_html), so it can never be opened in a browser.
   The GitHub workflow (cms-publish.yml) reads that file over SSH to send alerts, and
   removes devices that no longer accept them with:
       php api/alerts.php --remove <file with a JSON list of endpoints>
   No secret keys live in this file or anywhere on the public website.
   ========================================================================== */
declare(strict_types=1);

const TOPICS = ['live', 'events', 'messages'];   // same ids as ALERT_TOPICS in assets/js/main.js
const MAX_DEVICES = 50000;                       // safety limit
// Only the browsers' own alert services are accepted (Google, Mozilla, Apple, Microsoft)
const PUSH_HOSTS = '/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/i';

function store_file(): string {
  $dir = dirname(__DIR__, 2) . '/msc-alerts';    // public_html/api → public_html → the site folder above it
  if (!is_dir($dir)) mkdir($dir, 0700, true);
  return $dir . '/subscriptions.json';
}

/* Read, change and save the list while holding a lock, so two phones saving at once can't clash.
   The new list is written to a temporary file first, then swapped in. */
function with_list(callable $change): void {
  $file = store_file();
  $lock = fopen($file . '.lock', 'c');
  flock($lock, LOCK_EX);
  $list = is_file($file) ? (json_decode((string) file_get_contents($file), true) ?: []) : [];
  $list = $change($list);
  $tmp = $file . '.tmp';
  file_put_contents($tmp, json_encode($list, JSON_UNESCAPED_SLASHES));
  chmod($tmp, 0600);
  rename($tmp, $file);
  flock($lock, LOCK_UN);
  fclose($lock);
}

/* ---------- Used by the GitHub workflow (command line only) ---------- */
if (PHP_SAPI === 'cli') {
  if (($argv[1] ?? '') === '--remove' && is_file($argv[2] ?? '')) {
    $gone = json_decode((string) file_get_contents($argv[2]), true) ?: [];
    with_list(function (array $list) use ($gone) {
      foreach ($gone as $endpoint) unset($list[$endpoint]);
      return $list;
    });
    echo 'Removed ' . count($gone) . " device(s).\n";
  }
  exit;
}

/* ---------- Used by alerts.html ---------- */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function answer(int $code, array $body): void { http_response_code($code); echo json_encode($body); exit; }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') answer(405, ['ok' => false, 'error' => 'POST only']);
// Only our own pages may call this
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== ($_SERVER['HTTP_HOST'] ?? '')) answer(403, ['ok' => false, 'error' => 'Not allowed']);

$raw = (string) file_get_contents('php://input', false, null, 0, 8192);
$in = json_decode($raw, true);
if (!is_array($in)) answer(400, ['ok' => false, 'error' => 'Bad request']);

$action = $in['action'] ?? '';
$sub = $in['subscription'] ?? [];
$endpoint = is_array($sub) ? (string) ($sub['endpoint'] ?? '') : '';
$host = (string) parse_url($endpoint, PHP_URL_HOST);
if (strncmp($endpoint, 'https://', 8) !== 0 || strlen($endpoint) > 1000 || !preg_match(PUSH_HOSTS, $host)) answer(400, ['ok' => false, 'error' => 'Unknown alert service']);

if ($action === 'unsubscribe') {
  with_list(function (array $list) use ($endpoint) { unset($list[$endpoint]); return $list; });
  answer(200, ['ok' => true]);
}

if ($action !== 'subscribe' && $action !== 'update') answer(400, ['ok' => false, 'error' => 'Unknown action']);
$p256dh = (string) ($sub['keys']['p256dh'] ?? '');
$auth = (string) ($sub['keys']['auth'] ?? '');
if (!preg_match('/^[A-Za-z0-9_-]{80,100}$/', $p256dh) || !preg_match('/^[A-Za-z0-9_-]{16,32}$/', $auth)) answer(400, ['ok' => false, 'error' => 'Bad keys']);
$topics = array_values(array_intersect(TOPICS, is_array($in['topics'] ?? null) ? $in['topics'] : []));

$full = false;
with_list(function (array $list) use ($endpoint, $p256dh, $auth, $topics, &$full) {
  if (!isset($list[$endpoint]) && count($list) >= MAX_DEVICES) { $full = true; return $list; }
  $list[$endpoint] = ['keys' => ['p256dh' => $p256dh, 'auth' => $auth], 'topics' => $topics, 'saved' => gmdate('Y-m-d')];
  return $list;
});
if ($full) answer(503, ['ok' => false, 'error' => 'Full']);
answer(200, ['ok' => true]);
