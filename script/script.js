(() => {
    'use strict';

    const DEFAULT_DATA_URL = 'result.json';
    const DEFAULT_TARGET_WEIGHT_GRAMS = 7250;
    const REFRESH_INTERVAL_MS = 5000;
    const podiumPositions = [
        { rank: 2, className: 'second', medal: '🥈' },
        { rank: 1, className: 'first', medal: '🥇' },
        { rank: 3, className: 'third', medal: '🥉' }
    ];

    const params = new URLSearchParams(window.location.search);
    const dataUrl = params.get('data') || DEFAULT_DATA_URL;
    const urlTarget = Number(params.get('target'));
    const fallbackTarget = Number.isFinite(urlTarget) && urlTarget > 0
        ? urlTarget
        : DEFAULT_TARGET_WEIGHT_GRAMS;

    const statusElement = document.querySelector('#status');
    const contentElement = document.querySelector('#content');
    const countElement = document.querySelector('#catch-count');
    const targetElement = document.querySelector('#target-weight');
    const podiumElement = document.querySelector('#podium');
    const scoreboardElement = document.querySelector('#scoreboard');
    const fileInput = document.querySelector('#file-input');

    const escapeHtml = (value) => String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');

    const formatWeight = (grams) => {
        const kilograms = Number((Number(grams) / 1000).toFixed(3));
        return `${kilograms} kg`;
    };

    const formatTime = (date) => {
        const parsedDate = new Date(date);
        if (Number.isNaN(parsedDate.getTime())) return '–';

        return parsedDate.toLocaleTimeString('en-MY', {
            timeZone: 'Asia/Kuala_Lumpur',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });
    };

    const unpackPayload = (payload) => {
        if (Array.isArray(payload)) {
            return { catches: payload, targetWeightGrams: fallbackTarget };
        }

        const source = payload?.data && Array.isArray(payload.data.catches)
            ? payload.data
            : payload;

        if (!source || !Array.isArray(source.catches)) {
            throw new Error('JSON must be an array of catches or an object containing a catches array.');
        }

        const targetWeightGrams = Number(source.targetWeightGrams ?? fallbackTarget);
        if (!Number.isFinite(targetWeightGrams) || targetWeightGrams <= 0) {
            throw new Error('targetWeightGrams must be a positive number.');
        }

        return { catches: source.catches, targetWeightGrams };
    };

    const rankCatches = (catches, targetWeightGrams) => {
        const validCatches = catches.filter((catchRecord) => (
            catchRecord &&
            Number.isFinite(Number(catchRecord.weightGrams)) &&
            Number(catchRecord.weightGrams) <= targetWeightGrams
        ));

        const alreadyRanked = validCatches.length > 0 && validCatches.every(
            (catchRecord) => Number.isFinite(Number(catchRecord.rank))
        );

        if (alreadyRanked) {
            return [...validCatches].sort((a, b) => Number(a.rank) - Number(b.rank));
        }

        return [...validCatches]
            .sort((a, b) => {
                const aWeight = Number(a.weightGrams);
                const bWeight = Number(b.weightGrams);
                const aTime = new Date(a.caughtAt).getTime() || 0;
                const bTime = new Date(b.caughtAt).getTime() || 0;

                if (aWeight === targetWeightGrams && bWeight === targetWeightGrams) {
                    return bTime - aTime;
                }
                if (aWeight !== bWeight) return bWeight - aWeight;
                return aTime - bTime;
            })
            .map((catchRecord, index) => ({ ...catchRecord, rank: index + 1 }));
    };

    const podiumCard = (position, catchRecord) => {
        if (!catchRecord) {
            return `
                        <div class="podium-position ${position.className}">
                            <div class="podium-empty"></div>
                            <div class="podium-block">#${position.rank}</div>
                        </div>`;
        }

        return `
                    <article class="podium-position ${position.className}">
                        <div class="podium-details">
                            <span class="podium-medal" aria-label="Rank ${position.rank}">${position.medal}</span>
                            <span class="podium-name">${escapeHtml(catchRecord.name)}</span>
                            <strong class="podium-rod">No. Joran: ${escapeHtml(catchRecord.rodNumber)}</strong>
                            <strong class="podium-weight">${formatWeight(catchRecord.weightGrams)}</strong>
                            <time class="podium-time" datetime="${escapeHtml(catchRecord.caughtAt)}">${formatTime(catchRecord.caughtAt)}</time>
                        </div>
                        <div class="podium-block">#${escapeHtml(catchRecord.rank)}</div>
                    </article>`;
    };

    const scoreCard = (catchRecord) => `
                <article class="score-card">
                    <span class="score-rank">#${escapeHtml(catchRecord.rank)}</span>
                    <span class="score-name">${escapeHtml(catchRecord.name)}</span>
                    <strong class="score-rod">No. Joran: ${escapeHtml(catchRecord.rodNumber)}</strong>
                    <strong class="score-weight">${formatWeight(catchRecord.weightGrams)}</strong>
                    <time class="score-time" datetime="${escapeHtml(catchRecord.caughtAt)}">${formatTime(catchRecord.caughtAt)}</time>
                </article>`;

    const render = (payload) => {
        const { catches, targetWeightGrams } = unpackPayload(payload);
        const leaderboard = rankCatches(catches, targetWeightGrams);

        countElement.textContent = `${leaderboard.length} qualified ${leaderboard.length === 1 ? 'catch' : 'catches'}`;
        targetElement.textContent = `Target Weight: ${formatWeight(targetWeightGrams)}`;

        if (leaderboard.length === 0) {
            statusElement.textContent = 'No qualifying catches yet.';
            statusElement.className = 'status';
            statusElement.hidden = false;
            contentElement.hidden = true;
            return;
        }

        podiumElement.innerHTML = podiumPositions.map((position) => (
            podiumCard(position, leaderboard.find((item) => Number(item.rank) === position.rank))
        )).join('');
        scoreboardElement.innerHTML = leaderboard
            .filter((catchRecord) => Number(catchRecord.rank) > 3)
            .map(scoreCard)
            .join('');

        scoreboardElement.hidden = leaderboard.length <= 3;
        statusElement.hidden = true;
        contentElement.hidden = false;
    };

    const showLoadError = (error) => {
        const fileProtocolHint = window.location.protocol === 'file:'
            ? ' Browsers block automatic JSON loading from file://, so serve this folder over HTTP or choose the JSON file below.'
            : '';

        statusElement.className = 'status error';
        statusElement.hidden = false;
        contentElement.hidden = true;
        statusElement.innerHTML = `
                    <div>${escapeHtml(error.message)}${escapeHtml(fileProtocolHint)}</div>
                    <div class="file-fallback visible">
                        <button id="choose-file" class="file-button" type="button">Choose JSON file</button>
                    </div>`;
        document.querySelector('#choose-file').addEventListener('click', () => fileInput.click());
    };

    const loadFromUrl = async () => {
        try {
            const response = await fetch(`${dataUrl}${dataUrl.includes('?') ? '&' : '?'}_=${Date.now()}`, {
                cache: 'no-store'
            });
            if (!response.ok) throw new Error(`Could not load ${dataUrl} (${response.status}).`);
            render(await response.json());
        } catch (error) {
            showLoadError(error);
        }
    };

    fileInput.addEventListener('change', async () => {
        const [file] = fileInput.files;
        if (!file) return;

        try {
            render(JSON.parse(await file.text()));
        } catch (error) {
            showLoadError(new Error(`Could not read ${file.name}: ${error.message}`));
        }
    });

    loadFromUrl();
    if (window.location.protocol !== 'file:') {
        window.setInterval(loadFromUrl, REFRESH_INTERVAL_MS);
    }
})();