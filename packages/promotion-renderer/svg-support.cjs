const metrics = require('./svg-font-metrics.json'), catalog = require('./catalog.json');
const SVG_RENDERER_VERSION = 13;
function supportsSvg(config, source) {
    if (!catalog.templates[config.template]?.vers[config.version])
        return false;
    const values = [config.name, config.instagram, config.title, config.description, config.collectionTitle, config.publicationTitle, ...(config.artworkEdits || []).flatMap(e => [e.title, e.description])];
    if (source) {
        values.push(source.name, source.shortUrl);
        for (const id of config.artworkIds || []) {
            const work = source.works.find(w => w.id === id);
            if (work)
                values.push(work.title, work.description);
        }
    }
    return values.every(value => [...String(value || '')].every(c => metrics.widths[c.codePointAt(0)] !== undefined || /\s/.test(c)));
}
module.exports = { SVG_RENDERER_VERSION, supportsSvg };
