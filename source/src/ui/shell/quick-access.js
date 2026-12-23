import { userPrefs } from '../../ctx/prefs.js'

// סרגל הגישה המהירה
export const QA_DEFAULT = ['open', 'save', '|', 'undo', 'redo', '|', 'styles_pane', 'settings']
export const qaList = () =>
  Array.isArray(userPrefs.prefs?.qa) ? userPrefs.prefs.qa : (userPrefs.prefs.qa = [...QA_DEFAULT])
