const catalog = require('./catalog.json');
const {promotionTextIssues} = require('./native-text.cjs');
const SVG_RENDERER_VERSION = 14;
function supportsSvg(config, source) {
    if (!catalog.templates[config.template]?.vers[config.version])
        return false;
    return promotionTextIssues(config, source).length === 0;
}
module.exports = { SVG_RENDERER_VERSION, supportsSvg };
