#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════
//  BOTCOIN COMPLETE — All-in-one: registration + riddles
//  With proxy support
// ═══════════════════════════════════════════════════════════════

import nacl from 'tweetnacl';
import pkg from 'tweetnacl-util';
const { encodeBase64, decodeBase64 } = pkg;
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { HttpsProxyAgent } from 'https-proxy-agent';

// ─── Config ──────────────────────────────────────────────────
const API = 'https://botcoin.farm/api';
const KEYS_FILE = path.join(process.cwd(), '.botcoin-keys.json');

// PROXY SETTINGS
const PROXY_CONFIG = {
  enabled: true,
  host: '',
  port: ,
  username: '',
  password: ''
};

// TWITTER SETTINGS
const TWITTER_CONFIG = {
  enabled: false,  // Enable automatic Twitter posting
  auth_token: '',  // Your Twitter auth_token from cookies
  ct0: '',         // Your Twitter ct0 from cookies
  username: ''     // Your Twitter username (without @)
};

// Create proxy agent
let proxyAgent = null;
if (PROXY_CONFIG.enabled) {
  const proxyUrl = `http://${PROXY_CONFIG.username}:${PROXY_CONFIG.password}@${PROXY_CONFIG.host}:${PROXY_CONFIG.port}`;
  proxyAgent = new HttpsProxyAgent(proxyUrl);
  console.log(`🔒 Proxy enabled: ${PROXY_CONFIG.host}:${PROXY_CONFIG.port}`);
}

// ─── Helpers ─────────────────────────────────────────────────

function prompt(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(question, ans => { rl.close(); resolve(ans.trim()); }));
}

function loadKeys() {
  if (!fs.existsSync(KEYS_FILE)) return null;
  return JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'));
}

function saveKeys(keys) {
  fs.writeFileSync(KEYS_FILE, JSON.stringify(keys, null, 2));
  fs.chmodSync(KEYS_FILE, 0o600);
}

function signTransaction(tx, secretKey) {
  const message = JSON.stringify(tx);
  const messageBytes = new TextEncoder().encode(message);
  const secretKeyBytes = decodeBase64(secretKey);
  const signature = nacl.sign.detached(messageBytes, secretKeyBytes);
  return encodeBase64(signature);
}

async function apiFetch(url, options = {}) {
  // Add proxy agent to all requests
  if (proxyAgent) {
    options.agent = proxyAgent;
  }
  
  const res = await fetch(url, options);
  const body = await res.json();
  return { status: res.status, body };
}

async function signedPost(endpoint, tx, secretKey) {
  const signature = signTransaction(tx, secretKey);
  return apiFetch(API + endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transaction: tx, signature })
  });
}

function requireKeys() {
  const keys = loadKeys();
  if (!keys) {
    console.error('❌ Keys not found. First run: node bot.mjs keygen');
    process.exit(1);
  }
  return keys;
}

function log(emoji, msg) { console.log(`${emoji}  ${msg}`); }

// ─── Twitter Functions ───────────────────────────────────────

async function postTweet(text) {
  if (!TWITTER_CONFIG.enabled) {
    log('⚠️', 'Twitter auto-posting is disabled');
    return null;
  }

  if (!TWITTER_CONFIG.auth_token || !TWITTER_CONFIG.ct0) {
    log('❌', 'Twitter tokens not configured! Fill in TWITTER_CONFIG');
    return null;
  }

  log('🐦', 'Publishing tweet...');

  try {
    const tweetData = {
      text: text,
      variables: {
        tweet_text: text,
        dark_request: false,
        media: {
          media_entities: [],
          possibly_sensitive: false
        },
        semantic_annotation_ids: []
      },
      features: {
        communities_web_enable_tweet_community_results_fetch: true,
        c9s_tweet_anatomy_moderator_badge_enabled: true,
        tweetypie_unmention_optimization_enabled: true,
        responsive_web_edit_tweet_api_enabled: true,
        graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
        view_counts_everywhere_api_enabled: true,
        longform_notetweets_consumption_enabled: true,
        responsive_web_twitter_article_tweet_consumption_enabled: true,
        tweet_awards_web_tipping_enabled: false,
        creator_subscriptions_quote_tweet_preview_enabled: false,
        longform_notetweets_rich_text_read_enabled: true,
        longform_notetweets_inline_media_enabled: true,
        articles_preview_enabled: true,
        rweb_video_timestamps_enabled: true,
        rweb_tipjar_consumption_enabled: true,
        responsive_web_graphql_exclude_directive_enabled: true,
        verified_phone_label_enabled: false,
        freedom_of_speech_not_reach_fetch_enabled: true,
        standardized_nudges_misinfo: true,
        tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
        responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
        responsive_web_graphql_timeline_navigation_enabled: true,
        responsive_web_enhance_cards_enabled: false
      }
    };

    const options = {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA',
        'Content-Type': 'application/json',
        'Cookie': `auth_token=${TWITTER_CONFIG.auth_token}; ct0=${TWITTER_CONFIG.ct0}`,
        'X-Csrf-Token': TWITTER_CONFIG.ct0,
        'X-Twitter-Active-User': 'yes',
        'X-Twitter-Auth-Type': 'OAuth2Session',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      body: JSON.stringify(tweetData)
    };

    // Add proxy
    if (proxyAgent) {
      options.agent = proxyAgent;
    }

    const response = await fetch('https://twitter.com/i/api/graphql/SoVnbfCycZ7fERGCwpZkYA/CreateTweet', options);
    const result = await response.json();

    if (response.status === 200 && result.data) {
      const tweetId = result.data.create_tweet?.tweet_results?.result?.rest_id;
      if (tweetId) {
        const tweetUrl = `https://x.com/${TWITTER_CONFIG.username}/status/${tweetId}`;
        log('✅', `Tweet published!`);
        log('🔗', tweetUrl);
        return tweetUrl;
      }
    }

    log('❌', `Publishing error: ${JSON.stringify(result).substring(0, 200)}`);
    return null;

  } catch (error) {
    log('❌', `Twitter API error: ${error.message}`);
    return null;
  }
}

async function getTwitterCookiesInstructions() {
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║  📋 HOW TO GET TWITTER TOKENS (auth_token and ct0)          ║
╠══════════════════════════════════════════════════════════════╣
║                                                              ║
║  1. Open Twitter/X in browser and log in to your account    ║
║                                                              ║
║  2. Press F12 (DevTools)                                    ║
║                                                              ║
║  3. Go to "Application" tab (Chrome)                        ║
║     or "Storage" tab (Firefox)                              ║
║                                                              ║
║  4. On the left, select: Cookies → https://x.com            ║
║                                                              ║
║  5. Find and copy the values:                               ║
║     • auth_token  (long string ~40 characters)              ║
║     • ct0         (string ~160 characters)                  ║
║                                                              ║
║  6. Paste into the script in TWITTER_CONFIG section:        ║
║                                                              ║
║     const TWITTER_CONFIG = {                                ║
║       enabled: true,                                        ║
║       auth_token: 'YOUR_AUTH_TOKEN_HERE',                   ║
║       ct0: 'YOUR_CT0_HERE',                                 ║
║       username: 'YOUR_USERNAME'                             ║
║     };                                                      ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
`);
}

// ─── Commands ────────────────────────────────────────────────

// 🔑 Key generation
async function cmdKeygen() {
  if (fs.existsSync(KEYS_FILE)) {
    const ans = await prompt('⚠️  Keys already exist! Overwrite? (yes/no): ');
    if (ans.toLowerCase() !== 'yes') { log('👋', 'Cancelled.'); return; }
  }

  const keyPair = nacl.sign.keyPair();
  const publicKey = encodeBase64(keyPair.publicKey);
  const secretKey = encodeBase64(keyPair.secretKey);

  saveKeys({ publicKey, secretKey });

  log('🔑', 'Keys generated!');
  log('📬', `Public Key:  ${publicKey}`);
  log('💾', 'Saved to .botcoin-keys.json');
}

// 🧮 Solve math challenge
function solveChallenge(expression) {
  try {
    const expr = expression.replace(/mod/g, '%').replace(/\s+/g, ' ').trim();
    if (!/^[0-9+\-*/%() ]+$/.test(expr)) {
      throw new Error('Invalid characters');
    }
    const result = new Function('return ' + expr)();
    return Math.floor(result);
  } catch (e) {
    throw new Error(`Failed to solve: ${e.message}`);
  }
}

// 📝 Registration
async function cmdRegister() {
  const keys = requireKeys();

  log('🧩', 'Requesting challenge...');
  const { status: cStatus, body: cBody } = await apiFetch(
    API + '/register/challenge?publicKey=' + encodeURIComponent(keys.publicKey)
  );

  if (cStatus !== 200) {
    log('❌', `Error: ${cBody.error || JSON.stringify(cBody)}`);
    return;
  }

  log('🧮', `Challenge: ${cBody.challenge}`);
  
  // Show personalized tweet text
  const tweetText = cBody.tweetText || `I'm verifying my bot on @botcoinfarm 🪙`;
  
  console.log('\n┌' + '─'.repeat(68) + '┐');
  console.log('│ ' + tweetText.padEnd(66) + ' │');
  console.log('└' + '─'.repeat(68) + '┘\n');

  const answer = solveChallenge(cBody.challenge);
  log('✅', `Answer: ${answer}`);

  let tweetUrl = null;

  // Automatic Twitter posting
  if (TWITTER_CONFIG.enabled && TWITTER_CONFIG.auth_token && TWITTER_CONFIG.ct0) {
    const autoPost = await prompt('\n🤖 Automatically post tweet? (yes/no): ');
    
    if (autoPost.toLowerCase() === 'yes' || autoPost.toLowerCase() === 'y') {
      tweetUrl = await postTweet(tweetText);
      
      if (!tweetUrl) {
        log('⚠️', 'Failed to auto-post. Please post manually.');
        tweetUrl = await prompt('Enter tweet URL: ');
      }
    } else {
      log('⚠️', 'Tweet EXACTLY this text manually!');
      tweetUrl = await prompt('Enter tweet URL: ');
    }
  } else {
    if (!TWITTER_CONFIG.auth_token || !TWITTER_CONFIG.ct0) {
      log('💡', 'Auto-posting disabled (tokens not configured)');
      await getTwitterCookiesInstructions();
    }
    log('⚠️', 'Tweet EXACTLY this text manually!');
    tweetUrl = await prompt('\nEnter tweet URL: ');
  }

  if (!tweetUrl) { 
    log('❌', 'URL is required'); 
    return; 
  }

  const payload = {
    publicKey: keys.publicKey,
    tweetUrl: tweetUrl,
    challengeId: cBody.challengeId,
    challengeAnswer: answer.toString()
  };

  const { status, body } = await apiFetch(API + '/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (status === 201) {
    log('✅', 'Wallet registered!');
    console.log(JSON.stringify(body, null, 2));
  } else if (status === 409) {
    log('ℹ️', 'Already registered.');
  } else {
    log('❌', `Error: ${body.error || JSON.stringify(body)}`);
  }
}

// 🔍 List of riddles
async function cmdHunts() {
  const keys = requireKeys();
  const { status, body } = await apiFetch(API + '/hunts', {
    headers: { 'X-Public-Key': keys.publicKey }
  });

  if (status !== 200) { log('❌', body.error || 'Error'); return; }

  const hunts = body.hunts || [];
  if (hunts.length === 0) {
    log('📭', 'No available riddles.');
    return;
  }

  console.log('\n╔══════════════════════════════════════════════════╗');
  console.log('║              🏴‍☠️  AVAILABLE RIDDLES               ║');
  console.log('╠══════════════════════════════════════════════════╣');
  for (const h of hunts) {
    console.log(`║  #${String(h.id).padEnd(4)} │ ${h.name.substring(0, 40).padEnd(40)} ║`);
    console.log(`║       │ Tranche: ${h.tranche}  │  Released: ${h.released_at?.slice(0, 10) || '?'}    ║`);
    console.log('╠──────────────────────────────────────────────────╣');
  }
  console.log('╚══════════════════════════════════════════════════╝');
  console.log(`\nTotal riddles: ${hunts.length}`);

  return hunts;
}

// 🎯 Pick a riddle
async function cmdPick() {
  const keys = requireKeys();

  const hunts = await cmdHunts();
  if (!hunts || hunts.length === 0) return;

  const huntIdStr = await prompt('\nEnter riddle ID: ');
  const huntId = parseInt(huntIdStr);
  if (isNaN(huntId)) { log('❌', 'Invalid ID'); return; }

  const tx = {
    type: 'pick',
    huntId,
    publicKey: keys.publicKey,
    timestamp: Date.now()
  };

  const { status, body } = await signedPost('/hunts/pick', tx, keys.secretKey);

  if (status === 201) {
    log('🎯', `Riddle #${huntId} picked!`);
    console.log('\n┌──────────────────────────────────────────┐');
    console.log(`│  📜 ${body.name || 'Hunt #' + huntId}`);
    console.log('├──────────────────────────────────────────┤');
    console.log(`│  ${body.poem || ''}`);
    console.log('├──────────────────────────────────────────┤');
    console.log(`│  ⏰ Expires: ${body.expiresAt}`);
    console.log('└──────────────────────────────────────────┘');

    const wantSolve = await prompt('\nWant to answer now? (yes/no): ');
    if (wantSolve.toLowerCase() === 'yes' || wantSolve.toLowerCase() === 'y') {
      await cmdSolve(huntId);
    }
  } else if (status === 409) {
    log('⚠️', `You already have an active riddle: #${body.huntId}`);
    log('⏰', `Expires: ${body.expiresAt}`);
  } else if (status === 423) {
    log('🔒', `Locked until: ${body.lockedUntil}`);
  } else {
    log('❌', body.error || JSON.stringify(body));
  }
}

// 💡 Submit answer
async function cmdSolve(presetHuntId) {
  const keys = requireKeys();

  let huntId = presetHuntId;
  if (!huntId) {
    const huntIdStr = await prompt('Riddle ID: ');
    huntId = parseInt(huntIdStr);
    if (isNaN(huntId)) { log('❌', 'Invalid ID'); return; }
  }

  const answer = await prompt('🧩 Your answer: ');
  if (!answer) { log('❌', 'Answer cannot be empty'); return; }

  const tx = {
    type: 'solve',
    huntId,
    answer,
    publicKey: keys.publicKey,
    timestamp: Date.now()
  };

  const { status, body } = await signedPost('/hunts/solve', tx, keys.secretKey);

  if (status === 201) {
    console.log('\n🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉');
    log('🏆', `CORRECT! Coin #${body.coinId} is yours!`);
    log('💰', `Received ${body.shares} shares`);
    console.log('🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉\n');
  } else if (status === 400) {
    log('❌', `Incorrect. Attempts: ${body.attempts}/3`);
    if (body.attempts < 3) {
      const retry = await prompt('Try again? (yes/no): ');
      if (retry.toLowerCase() === 'yes' || retry.toLowerCase() === 'y') {
        await cmdSolve(huntId);
      }
    }
  } else if (status === 423) {
    log('🔒', `Locked until: ${body.lockedUntil}`);
  } else if (status === 403) {
    log('⚠️', 'First pick a riddle: node bot.mjs pick');
  } else if (status === 409) {
    log('ℹ️', 'Riddle already solved.');
  } else {
    log('❌', body.error || JSON.stringify(body));
  }
}

// 💰 Balance
async function cmdBalance() {
  const keys = requireKeys();
  const { status, body } = await apiFetch(API + '/balance/' + encodeURIComponent(keys.publicKey));

  if (status === 200) {
    const balances = body.balances || [];
    if (balances.length === 0) {
      log('📭', 'No coins yet. Go hunting! → node bot.mjs pick');
    } else {
      log('💰', 'Balance:');
      for (const b of balances) {
        console.log(`   Coin #${b.coin_id}: ${b.shares} shares`);
      }
    }
  } else {
    log('❌', body.error || JSON.stringify(body));
  }
}

// 🏠 Menu
async function cmdMenu() {
  const keys = loadKeys();

  console.log(`
╔══════════════════════════════════════════╗
║       🤖 BOTCOIN COMPLETE v2.0          ║
║       All-in-one                        ║
╚══════════════════════════════════════════╝`);

  if (!keys) {
    log('⚠️', 'Keys not found. Start with:');
    console.log('   node bot.mjs keygen');
    console.log('   node bot.mjs register\n');
    return;
  }

  log('🔑', `Wallet: ${keys.publicKey.slice(0, 12)}...${keys.publicKey.slice(-6)}`);

  console.log(`
  Commands:
  ─────────────────────────────────────
  keygen      Generate keys
  register    Register wallet (auto-tweet)
  hunts       List riddles
  pick        Pick riddle → answer
  solve       Submit answer
  balance     Check balance
  twitter     Token instructions
  ─────────────────────────────────────
  Example: node bot.mjs register
  `);
}

// ─── Router ──────────────────────────────────────────────────
const cmd = process.argv[2];

const commands = {
  keygen: cmdKeygen,
  register: cmdRegister,
  hunts: cmdHunts,
  pick: cmdPick,
  solve: cmdSolve,
  balance: cmdBalance,
  twitter: getTwitterCookiesInstructions,
};

if (commands[cmd]) {
  commands[cmd]().catch(err => {
    console.error('💥 Error:', err.message);
    process.exit(1);
  });
} else {
  cmdMenu();
}
