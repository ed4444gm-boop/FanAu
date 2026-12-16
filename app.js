const SUPABASE_URL = 'https://' + 'qqbgwygteckhihccjktm' + '.supabase.co';
const SUPABASE_KEY = 'sb_publishable_mn7c8bQpkb0m8I6bZ6WdRw_KKV8_Jnx';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const tg = window.Telegram?.WebApp;
if (tg) tg.expand();

const tgUser = tg?.initDataUnsafe?.user;
const USER_ID = tgUser ? String(tgUser.id) : 'pc_test_id';
const USER_NAME = tgUser ? (tgUser.username ? `@${tgUser.username}` : tgUser.first_name) : 'Тестовый Маг (ПК)';
document.getElementById('userNameDisplay').textContent = `Игрок: ${USER_NAME}`;

let balance = 500, stars = 10, tokens = 0, items = [];
let meta = { my_bids: {}, bid_counts: {}, raid_sums: {}, my_raids: {}, guild_bank: 0, total_users: 1 };

async function loadAllData() {
    let { data: u } = await db.from('users').select('*').eq('tg_id', USER_ID).maybeSingle();
    if (!u) {
        const res = await db.from('users').insert([{
            tg_id: USER_ID, username: USER_NAME, balance: 500, stars: 10, guild_tokens: 0
        }]).select().single();
        u = res.data;
    }
    if (u) {
        balance = u.balance;
        stars = u.stars;
        tokens = u.guild_tokens || 0;
        document.getElementById('userBalance').textContent = balance;
        document.getElementById('userStars').textContent = stars;
        document.getElementById('userTokens').textContent = tokens;

        const canClaim = !u.last_claim || (new Date(u.last_claim).getTime() + 3600000 <= Date.now());
        const cBtn = document.getElementById('claimBtn');
        cBtn.disabled = !canClaim;
        cBtn.textContent = canClaim ? '⏳ +Доход' : '⏳ Ждем час';
    }

    const [itemsRes, metaRes] = await Promise.all([
        db.from('items').select('*').order('id', { ascending: false }),
        db.rpc('get_game_meta', { p_user_id: USER_ID })
    ]);

    items = itemsRes.data || [];
    if (metaRes.data) {
        meta = metaRes.data;
        document.getElementById('guildBankDisplay').textContent = meta.guild_bank || 0;
    }
    renderAll();
}

function switchTab(tab) {
    ['Auction', 'Catalog', 'Inventory', 'Create', 'Purgatory', 'Shame'].forEach(n => {
        document.getElementById('view' + n).classList.add('hidden');
        document.getElementById('tab' + n).classList.remove('active');
    });
    const cap = tab.charAt(0).toUpperCase() + tab.slice(1);
    document.getElementById('view' + cap).classList.remove('hidden');
    document.getElementById('tab' + cap).classList.add('active');
    loadAllData();
}

async function runRpc(fn, params) {
    const { data, error } = await db.rpc(fn, params);
    if (error) alert('Ошибка: ' + error.message);
    else if (data && data !== 'OK') alert(data);
    await loadAllData();
}

async function createItem() {
    const name = document.getElementById('itemName').value.trim();
    const desc = document.getElementById('itemDesc').value.trim();
    const mins = parseInt(document.getElementById('itemDuration').value);
    if (!name || !desc) return alert('Заполните название и описание!');

    const btn = document.getElementById('createBtn');
    btn.disabled = true;
    const { data, error } = await db.rpc('create_item_tx', {
        p_name: name, p_desc: desc, p_mins: mins, p_author_id: USER_ID, p_author_name: USER_NAME
    });
    btn.disabled = false;
    if (error || data !== 'OK') return alert(error ? error.message : data);

    document.getElementById('itemName').value = '';
    document.getElementById('itemDesc').value = '';
    switchTab('auction');
}

function placeBid(id) {
    const cur = meta.my_bids[id] || 0;
    const val = parseInt(prompt(`Слепая ставка (старт 5 🪙, ваша текущая: ${cur} 🪙).\nПобедитель платит ставку 2-го места:`, Math.max(5, cur + 10)));
    if (!isNaN(val)) runRpc('place_bid_tx', { p_item_id: id, p_amount: val, p_bidder_id: USER_ID, p_bidder_name: USER_NAME });
}

function listFromInv(id) {
    const mins = parseInt(prompt('На сколько минут выставить лот? (5, 60, 360 или 1440):', '60'));
    if (!isNaN(mins)) runRpc('list_item_tx', { p_item_id: id, p_mins: mins, p_user_id: USER_ID });
}

function fundRaid(id, target, curSum) {
    const left = Math.max(1, target - curSum);
    const val = parseInt(prompt(`Вклад в налет Гильдии Воров (осталось: ${left} 🪙).\nВклад от 10% цели дает жетоны 🏴‍☠️:`, Math.min(left, 20)));
    if (!isNaN(val) && val > 0) runRpc('guild_raid_tx', { p_item_id: id, p_amount: val, p_user_id: USER_ID, p_user_name: USER_NAME });
}

const claimHourly = () => runRpc('claim_hourly_tx', { p_user_id: USER_ID });
const finishAuction = (id) => runRpc('finish_auction_tx', { p_item_id: id });
const likeItem = (id) => runRpc('like_item_tx', { p_item_id: id, p_voter_id: USER_ID });
const toggleSafe = (id) => runRpc('toggle_safe_tx', { p_item_id: id, p_user_id: USER_ID });
const reportItem = (id, stage) => runRpc('report_item_tx', { p_item_id: id, p_user_id: USER_ID, p_stage: stage });
const meltItem = (id) => { if (confirm('Расплавить артефакт за +25 🪙 и +2 ⭐?')) runRpc('melt_item_tx', { p_item_id: id, p_user_id: USER_ID }); };
function escapeHTML(str) {
    const d = document.createElement('div');
    d.textContent = str || '';
    return d.innerHTML;
}

function formatTimeLeft(ts) {
    const diff = new Date(ts).getTime() - Date.now();
    if (diff <= 0) return '⏰ Время вышло';
    const m = Math.floor(diff / 60000);
    return m >= 60 ? `⏳ ${Math.floor(m / 60)}ч ${m % 60}м` : `⏳ ${m}м ${Math.floor((diff % 60000) / 1000)}с`;
}

function isInSafe(item) {
    return item.safe_until && new Date(item.safe_until).getTime() > Date.now();
}

function renderCard(item, mode, idx = 0) {
    const isMine = item.owner_id === USER_ID;
    const isAuthor = item.author_id === USER_ID;
    const expired = item.ends_at && new Date(item.ends_at).getTime() <= Date.now();
    const ownersCount = (item.unique_owners && item.unique_owners.length) ? item.unique_owners.length : 1;

    let raidHTML = '';
    if (mode === 'catalog' && !item.on_sale && !isMine) {
        const curSum = meta.raid_sums[item.id] || 0;
        const mySum = meta.my_raids[item.id] || 0;
        const target = Math.max(10, (item.last_sold_price + item.likes) * 4);
        raidHTML = `
            <div class="raid-bar">
                <span>🗡️ Налет Гильдии: <b>${curSum} / ${target} 🪙</b>${mySum ? ` (ваш: ${mySum}🪙)` : ''}</span>
                <button class="small-btn buy-btn" onclick="fundRaid(${item.id}, ${target}, ${curSum})">Занести</button>
            </div>`;
    }

    let actions = '';
    if (mode === 'auction') {
        const bidCnt = meta.bid_counts[item.id] || 0;
        const myBid = meta.my_bids[item.id];
        const timeInfo = `<span style="font-size:11px; color:#fbbf24;">${formatTimeLeft(item.ends_at)} • Ставок: ${bidCnt}${myBid ? ` (ваша: ${myBid}🪙)` : ''}</span>`;
        actions = expired
            ? `${timeInfo} <button class="small-btn buy-btn" onclick="finishAuction(${item.id})">Итог торгов</button>`
            : `${timeInfo} <button class="small-btn buy-btn" onclick="placeBid(${item.id})">${isMine ? 'Защитная ставка' : 'Сделать ставку'}</button>`;
    } else if (mode === 'catalog') {
        actions = item.on_sale
            ? `<span style="color:#4ade80;font-size:12px;">На торгах</span>`
            : `<span style="color:#a1a1aa;font-size:12px;">В коллекции</span>`;
    } else if (mode === 'inventory') {
        if (item.on_sale) {
            actions = `<span style="color:#fbbf24;font-size:12px;">На торгах (${formatTimeLeft(item.ends_at)})</span>`;
        } else if (isInSafe(item)) {
            actions = `<button class="small-btn" onclick="toggleSafe(${item.id})">🔓 Вынуть (${formatTimeLeft(item.safe_until)})</button>`;
        } else {
            actions = `
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    <button class="small-btn" onclick="toggleSafe(${item.id})">🔒 Сейф</button>
                    <button class="small-btn" onclick="meltItem(${item.id})">🔥 +25🪙/+2⭐</button>
                    <button class="small-btn buy-btn" onclick="listFromInv(${item.id})">На торги</button>
                </div>`;
        }
    } else if (mode === 'purgatory') {
        actions = `
            <div style="display:flex;gap:6px;">
                <button class="small-btn buy-btn" onclick="reportItem(${item.id}, 'purge_save')">🛡️ Оправдать (50%)</button>
                <button class="small-btn danger-btn" onclick="reportItem(${item.id}, 'purge_ban')">💩 В Антирейтинг (75%)</button>
            </div>`;
    }

    const likeBtn = (mode === 'auction' || mode === 'catalog')
        ? `<button class="small-btn" ${(isMine || isAuthor || stars <= 0) ? 'disabled' : ''} onclick="likeItem(${item.id})">⭐ ${item.likes}</button>`
        : `<span style="font-size:12px;">⭐ ${item.likes}</span>`;

    const flagBtn = (mode === 'auction' || mode === 'catalog') && !isMine && !item.immune
        ? `<button class="small-btn" title="Пожаловаться" onclick="reportItem(${item.id}, 'report')">🚩</button>`
        : '';

    return `
        <div class="item-header">
            <span class="item-title">${mode === 'catalog' ? `#${idx + 1} ` : ''}${escapeHTML(item.name)}</span>
            <span class="item-badge">📜 Владельцев: ${ownersCount}</span>
        </div>
        <div class="item-meta">Автор: ${escapeHTML(item.author)} • Владелец: ${escapeHTML(item.owner)}</div>
        <div class="item-desc">${escapeHTML(item.description)}</div>
        ${raidHTML}
        <div class="item-footer">
            <div style="display:flex;gap:6px;align-items:center;">${likeBtn}${flagBtn}</div>
            ${actions}
        </div>`;
}

function renderAll() {
    const normal = items.filter(i => i.mod_status === 'normal');
    const myItems = normal.filter(i => i.owner_id === USER_ID);
    const catalogItems = normal.filter(i => !isInSafe(i)).sort((a, b) => b.likes - a.likes || b.id - a.id);
    const purgItems = items.filter(i => i.mod_status === 'purgatory');
    const shameItems = items.filter(i => i.mod_status === 'shame');

    document.getElementById('invCount').textContent = myItems.length;
    document.getElementById('purgCount').textContent = purgItems.length;

    const fill = (elId, arr, mode, emptyTxt) => {
        const el = document.getElementById(elId);
        el.innerHTML = '';
        if (!arr.length) {
            el.innerHTML = `<div class="empty-msg">${emptyTxt}</div>`;
            return;
        }
        arr.forEach((it, idx) => {
            const c = document.createElement('div');
            c.className = 'item-card';
            c.innerHTML = renderCard(it, mode, idx);
            el.appendChild(c);
        });
    };

    fill('viewAuction', normal.filter(i => i.on_sale), 'auction', 'Активных торгов пока нет.');
    fill('viewCatalog', catalogItems, 'catalog', 'Зал Славы пуст.');
    fill('viewInventory', myItems, 'inventory', 'Ваш сундук пуст.');
    fill('viewPurgatory', purgItems, 'purgatory', 'В Очистке никого нет.');
    fill('viewShame', shameItems, 'shame', 'Антирейтинг пуст.');
}

loadAllData();
