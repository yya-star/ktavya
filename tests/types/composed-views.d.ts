// composeParts copies prototype methods into a single live instance.
// Resolve every dependency through its original declaration. Keeping the
// property names explicit makes an accidental cross-component call visible.

import type { PageWrite } from '../../source/src/ui/pages/pagewrite.js'
import type { PWMeasure } from '../../source/src/ui/pages/pagewrite/measure.js'
import type { PWFill } from '../../source/src/ui/pages/pagewrite/fillcols.js'
import type { PWSides } from '../../source/src/ui/pages/pagewrite/sides.js'
import type { PWRender } from '../../source/src/ui/pages/pagewrite/render.js'
import type { PWLive } from '../../source/src/ui/pages/pagewrite/live.js'
import type { PWMargin } from '../../source/src/ui/pages/pagewrite/margin.js'
declare module '../../source/src/ui/pages/pagewrite.js' {
  interface PageWrite
    extends
      Pick<PWFill, 'fillPage'>,
      Pick<
        PWMeasure,
        | 'markWidth'
        | 'recordMarks'
        | 'extendWindow'
        | 'windowEndPos'
        | 'tailSame'
        | 'stateAt'
        | 'leaves'
        | 'rect'
        | 'linesOf'
        | 'lineStart'
        | 'blockEdges'
        | 'headRepH'
        | 'onePage'
        | 'blockTop'
        | 'trySplit'
        | 'sysSig'
        | 'labelOf'
        | 'measureNotes'
        | 'lhPx'
        | 'rowPadPx'
      >,
      Pick<PWSides, 'renderSides' | 'sideLeftAt' | 'placeMargin' | 'lookSide' | 'sideLook'>,
      Pick<
        PWRender,
        | 'ser'
        | 'staticContent'
        | 'buildRow'
        | 'updateRow'
        | 'buildHead'
        | 'pageEl'
        | 'render'
        | 'wholeEl'
        | 'clipEl'
        | 'clipsOf'
        | 'cloneRow'
        | 'setHome'
        | 'assignHomes'
        | 'relocateLive'
        | 'splitIndents'
        | 'setHead'
        | 'renderEnd'
        | 'colFix'
        | 'wrap'
        | 'pageByUid'
        | 'refPasses'
        | 'renderedSig'
      >,
      Pick<
        PWLive,
        | 'scrollAnchor'
        | 'restoreAnchor'
        | 'posOf'
        | 'focusNote'
        | 'mount'
        | 'placeAt'
        | 'unmount'
        | 'dispatchInner'
        | 'syncLive'
        | 'arrow'
        | 'toBody'
      >,
      Pick<
        PWMargin,
        | 'editName'
        | 'renameSystem'
        | 'sepMenu'
        | 'setSepLabel'
        | 'setSep'
        | 'sideSystem'
        | 'installMargin'
        | 'addSide'
        | 'vertical'
        | 'installArrowWatch'
        | 'fromArrow'
        | 'arrowAt'
        | 'goalHead'
        | 'goalX'
      > {}
}
declare module '../../source/src/ui/pages/pagewrite/measure.js' {
  interface PWMeasure {
    buildHead: PWRender['buildHead']
    buildRow: PWRender['buildRow']
    capCut: PageWrite['capCut']
    hcache: PageWrite['hcache']
    headCache: PageWrite['headCache']
    indentCache: PageWrite['indentCache']
    mnotes: PageWrite['mnotes']
    pageEls: PageWrite['pageEls']
    ratio: PageWrite['ratio']
    uidSeq: PageWrite['uidSeq']
  }
}
declare module '../../source/src/ui/pages/pagewrite/sides.js' {
  interface PWSides {
    buildRow: PWRender['buildRow']
    ghost: PageWrite['ghost']
    margin: PageWrite['margin']
    pageTop: PageWrite['pageTop']
    pages: PageWrite['pages']
    paper: PageWrite['paper']
    ratio: PageWrite['ratio']
    updateRow: PWRender['updateRow']
  }
}
declare module '../../source/src/ui/pages/pagewrite/render.js' {
  interface PWRender {
    balEl: PageWrite['balEl']
    capCut: PageWrite['capCut']
    colInfo: PageWrite['colInfo']
    editName: PWMargin['editName']
    firstHeader: PageWrite['firstHeader']
    indentCache: PageWrite['indentCache']
    indentEl: PageWrite['indentEl']
    labelOf: PWMeasure['labelOf']
    lastHeights: PageWrite['lastHeights']
    lhPx: PWMeasure['lhPx']
    live: PageWrite['live']
    mount: PWLive['mount']
    noteColsOn: PageWrite['noteColsOn']
    pageEls: PageWrite['pageEls']
    paginate: PageWrite['paginate']
    paper: PageWrite['paper']
    posOf: PWLive['posOf']
    ratio: PageWrite['ratio']
    renderSides: PWSides['renderSides']
    rowPadPx: PWMeasure['rowPadPx']
    rows: PageWrite['rows']
    schedule: PageWrite['schedule']
    sepMenu: PWMargin['sepMenu']
    sysSig: PWMeasure['sysSig']
    toBody: PWLive['toBody']
    unmount: PWLive['unmount']
  }
}
declare module '../../source/src/ui/pages/pagewrite/live.js' {
  interface PWLive {
    active: PageWrite['active']
    pages: PageWrite['pages']
    paginate: PageWrite['paginate']
    relocateLive: PWRender['relocateLive']
    rows: PageWrite['rows']
    staticContent: PWRender['staticContent']
    ws: PageWrite['ws']
  }
}
declare module '../../source/src/ui/pages/pagewrite/margin.js' {
  interface PWMargin {
    active: PageWrite['active']
    ghost: PageWrite['ghost']
    paper: PageWrite['paper']
    ratio: PageWrite['ratio']
    sideLeftAt: PWSides['sideLeftAt']
  }
}

import type { LeafletView } from '../../source/src/ui/leaflet/leafview.js'
import type { LVActions } from '../../source/src/ui/leaflet/view/actions.js'
import type { LVBar } from '../../source/src/ui/leaflet/view/bar.js'
import type { LVInput } from '../../source/src/ui/leaflet/view/input.js'
import type { LVView } from '../../source/src/ui/leaflet/view/view.js'
declare module '../../source/src/ui/leaflet/leafview.js' {
  interface LeafletView
    extends
      Pick<
        LVView,
        | 'sync'
        | 'schedule'
        | 'ensureMoveable'
        | 'frame'
        | 'frameEl'
        | 'transform'
        | 'wireMoveable'
        | 'setTarget'
        | 'commit'
        | 'render'
        | 'drawFrame'
        | 'hostsOf'
        | 'valign'
        | 'assets'
      >,
      Pick<LVInput, 'onDown' | 'onDbl' | 'onKey' | 'select' | 'enterEdit' | 'mountEditor' | 'exitEdit' | 'home'>,
      Pick<
        LVActions,
        | 'needLeaflet'
        | 'center'
        | 'currentPage'
        | 'topZ'
        | 'addText'
        | 'addShape'
        | 'addImage'
        | 'pickImage'
        | 'setImageSrc'
        | 'deleteFrame'
        | 'duplicate'
        | 'layer'
        | 'toggle'
        | 'set'
        | 'startLink'
        | 'finishLink'
        | 'unlink'
        | 'addPage'
        | 'deletePage'
        | 'pageBg'
        | 'pageBorder'
        | 'pageSize'
        | 'setZoom'
        | 'fitWidth'
      >,
      Pick<
        LVBar,
        | 'drawBar'
        | 'markGroup'
        | 'groupFrames'
        | 'align'
        | 'distribute'
        | 'matchSize'
        | 'autoContinue'
        | 'overflowList'
        | 'goToFrame'
        | 'print'
      > {}
}
declare module '../../source/src/ui/leaflet/view/actions.js' {
  interface LVActions {
    L: LeafletView['L']
    active: LeafletView['active']
    canvas: LeafletView['canvas']
    commit: LVView['commit']
    enterEdit: LVInput['enterEdit']
    frame: LVView['frame']
    pane: LeafletView['pane']
    render: LVView['render']
    scroller: LeafletView['scroller']
    select: LVInput['select']
  }
}
declare module '../../source/src/ui/leaflet/view/bar.js' {
  interface LVBar {
    L: LeafletView['L']
    active: LeafletView['active']
    addPage: LVActions['addPage']
    bar: LeafletView['bar']
    canvas: LeafletView['canvas']
    commit: LVView['commit']
    currentPage: LVActions['currentPage']
    deleteFrame: LVActions['deleteFrame']
    deletePage: LVActions['deletePage']
    duplicate: LVActions['duplicate']
    editing: LeafletView['editing']
    enterEdit: LVInput['enterEdit']
    exitEdit: LVInput['exitEdit']
    frame: LVView['frame']
    frameEl: LVView['frameEl']
    group: LeafletView['group']
    layer: LVActions['layer']
    pageBg: LVActions['pageBg']
    pageBorder: LVActions['pageBorder']
    pickImage: LVActions['pickImage']
    render: LVView['render']
    select: LVInput['select']
    set: LVActions['set']
    startLink: LVActions['startLink']
    styleEl: LeafletView['styleEl']
    toggle: LVActions['toggle']
    unlink: LVActions['unlink']
  }
}
declare module '../../source/src/ui/leaflet/view/input.js' {
  interface LVInput {
    autoContinue: LVBar['autoContinue']
    canvas: LeafletView['canvas']
    commit: LVView['commit']
    deleteFrame: LVActions['deleteFrame']
    drawBar: LVBar['drawBar']
    finishLink: LVActions['finishLink']
    frame: LVView['frame']
    frameEl: LVView['frameEl']
    group: LeafletView['group']
    markGroup: LVBar['markGroup']
    moveable: LeafletView['moveable']
    overflowList: LVBar['overflowList']
    pane: LeafletView['pane']
    pickImage: LVActions['pickImage']
    render: LVView['render']
    scroller: LeafletView['scroller']
    setTarget: LVView['setTarget']
    startLink: LVActions['startLink']
  }
}
declare module '../../source/src/ui/leaflet/view/view.js' {
  interface LVView {
    L: LeafletView['L']
    active: LeafletView['active']
    canvas: LeafletView['canvas']
    drawBar: LVBar['drawBar']
    editing: LeafletView['editing']
    markGroup: LVBar['markGroup']
    mountEditor: LVInput['mountEditor']
    pane: LeafletView['pane']
    scroller: LeafletView['scroller']
    sizer: LeafletView['sizer']
    styleEl: LeafletView['styleEl']
    zoom: LeafletView['zoom']
  }
}
