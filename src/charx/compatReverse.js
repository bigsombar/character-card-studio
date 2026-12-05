import {
    applyProvenanceReferences,
    hasProvenanceData,
    readProvenance,
    removeAddedAssets,
    removeProvenance,
    restoreRenamedAssets,
} from './compatProvenance';
import { restoreRisuHeuristic } from './risuReverse';
import { restoreSillyTavernHeuristic } from './sillyTavernReverse';

function cloneCard(card) {
    if (typeof structuredClone === 'function') return structuredClone(card);
    return JSON.parse(JSON.stringify(card));
}

function setAssets(data, assets) {
    if (assets.length > 0) data.assets = assets;
    else delete data.assets;
}

function plural(count, singular, pluralForm) {
    return `${count} ${count === 1 ? singular : pluralForm}`;
}

function restoreWithProvenance(card, provenance) {
    let next = cloneCard(card);
    const warnings = [];
    const applied = applyProvenanceReferences(next, provenance);

    if (applied.unresolved > 0) {
        warnings.push({
            code: 'CHARX_COMPAT_PARTIAL',
            message: `This CHARX was exported with ${provenance.mode === 'risu' ? 'RisuAI' : 'SillyTavern'} compatibility, but ${plural(applied.unresolved, 'stored reference no longer matches', 'stored references no longer match')} the text. Remaining references were restored on a best-effort basis.`,
        });
    }

    // Remove the manifest before dropping mirrors: a stored original can legitimately contain a
    // canonical asset URI, and scanning for it would otherwise keep every RisuAI alias.
    removeProvenance(next);

    if (provenance.mode === 'risu') {
        const heuristic = restoreRisuHeuristic(next, {cleanup: false});
        if (heuristic.restored) next = heuristic.card;
        warnings.push(...heuristic.warnings);

        const data = next.data;
        const removed = removeAddedAssets(data.assets, provenance.addedAssets, {checkUriUsage: false});
        setAssets(data, removed.assets);

        return {
            card: next,
            restored: true,
            mode: 'risu',
            converted: applied.converted + heuristic.converted,
            warnings,
        };
    }

    const heuristic = restoreSillyTavernHeuristic(next);
    if (heuristic.restored) next = heuristic.card;
    warnings.push(...heuristic.warnings);

    const data = next.data;
    const removed = removeAddedAssets(data.assets, provenance.addedAssets, {
        checkUriUsage: true,
        data,
    });
    setAssets(data, removed.assets);

    if (removed.kept > 0) {
        warnings.push({
            code: 'ST_REVERSE_MIRROR_KEPT',
            message: `${plural(removed.kept, 'portrait mirror is', 'portrait mirrors are')} still referenced outside the compatibility references and were kept.`,
        });
    }

    const renamed = restoreRenamedAssets(next, provenance.renamedAssets);
    warnings.push(...renamed.warnings);

    return {
        card: next,
        restored: true,
        mode: 'sillytavern',
        converted: applied.converted + heuristic.converted,
        warnings,
    };
}

function restoreHeuristic(card) {
    const warnings = [];

    const risu = restoreRisuHeuristic(card);
    let next = risu.restored ? risu.card : card;
    warnings.push(...risu.warnings);

    const sillyTavern = restoreSillyTavernHeuristic(next);
    if (sillyTavern.restored) next = sillyTavern.card;
    warnings.push(...sillyTavern.warnings);

    if (!risu.restored && !sillyTavern.restored) {
        return {card, restored: false, mode: null, converted: 0, warnings: []};
    }

    const modes = [];
    if (risu.restored) modes.push('RisuAI');
    if (sillyTavern.restored) modes.push('SillyTavern');
    const converted = risu.converted + sillyTavern.converted;

    warnings.unshift({
        code: 'CHARX_COMPAT_RESTORED',
        message: `This CHARX was exported with ${modes.join(' and ')} compatibility. ${plural(converted, 'media reference was', 'media references were')} converted back to embeded://.`,
    });

    return {
        card: next,
        restored: true,
        mode: modes.length === 1 ? modes[0].toLowerCase() : 'mixed',
        converted,
        warnings,
    };
}

/**
 * Restores a CHARX compatibility export on import.
 *
 * New exports carry an exact provenance manifest and are restored verbatim. Older exports fall
 * back to heuristics: RisuAI macros are resolved through `x-risu-asset` aliases, and SillyTavern
 * paths are matched against the asset list. Both fallbacks leave unresolved references untouched.
 *
 * @param {Object} card Normalized CCv3 card from `card.json`
 * @returns {{
 *   card: Object,
 *   restored: boolean,
 *   mode: 'risu'|'sillytavern'|'mixed'|null,
 *   converted: number,
 *   warnings: Array<{code: string, message: string}>,
 * }}
 */
export default function restoreCompatCard(card) {
    if (!card?.data) {
        return {card, restored: false, mode: null, converted: 0, warnings: []};
    }

    const provenance = readProvenance(card);
    if (provenance && hasProvenanceData(provenance)) {
        return restoreWithProvenance(card, provenance);
    }

    return restoreHeuristic(card);
}
