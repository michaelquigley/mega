// every icon in the ui: material icons from @material-design-icons/svg,
// pinned exactly, each imported as raw svg text so it is embedded in the
// build. no icon font, nothing fetched at runtime. the svg text is ours, from
// the package at build time, never message content.
import addComment from '@material-design-icons/svg/filled/add_comment.svg?raw'
import archive from '@material-design-icons/svg/filled/archive.svg?raw'
import arrowDownward from '@material-design-icons/svg/filled/arrow_downward.svg?raw'
import arrowUpward from '@material-design-icons/svg/filled/arrow_upward.svg?raw'
import block from '@material-design-icons/svg/filled/block.svg?raw'
import layers from '@material-design-icons/svg/filled/layers.svg?raw'
import settings from '@material-design-icons/svg/filled/settings.svg?raw'
import add from '@material-design-icons/svg/filled/add.svg?raw'
import build from '@material-design-icons/svg/filled/build.svg?raw'
import check from '@material-design-icons/svg/filled/check.svg?raw'
import chevronRight from '@material-design-icons/svg/filled/chevron_right.svg?raw'
import close from '@material-design-icons/svg/filled/close.svg?raw'
import code from '@material-design-icons/svg/filled/code.svg?raw'
import contentCopy from '@material-design-icons/svg/filled/content_copy.svg?raw'
import createNewFolder from '@material-design-icons/svg/filled/create_new_folder.svg?raw'
import dns from '@material-design-icons/svg/filled/dns.svg?raw'
import deleteIcon from '@material-design-icons/svg/filled/delete.svg?raw'
import doneAll from '@material-design-icons/svg/filled/done_all.svg?raw'
import download from '@material-design-icons/svg/filled/download.svg?raw'
import edit from '@material-design-icons/svg/filled/edit.svg?raw'
import editOff from '@material-design-icons/svg/filled/edit_off.svg?raw'
import errorOutline from '@material-design-icons/svg/filled/error_outline.svg?raw'
import expandMore from '@material-design-icons/svg/filled/expand_more.svg?raw'
import formatQuote from '@material-design-icons/svg/filled/format_quote.svg?raw'
import formatListBulleted from '@material-design-icons/svg/filled/format_list_bulleted.svg?raw'
import doubleLeft from '@material-design-icons/svg/filled/keyboard_double_arrow_left.svg?raw'
import doubleRight from '@material-design-icons/svg/filled/keyboard_double_arrow_right.svg?raw'
import lightbulb from '@material-design-icons/svg/filled/lightbulb.svg?raw'
import logout from '@material-design-icons/svg/filled/logout.svg?raw'
import moreVert from '@material-design-icons/svg/filled/more_vert.svg?raw'
import notes from '@material-design-icons/svg/filled/notes.svg?raw'
import pause from '@material-design-icons/svg/filled/pause.svg?raw'
import playArrow from '@material-design-icons/svg/filled/play_arrow.svg?raw'
import powerSettingsNew from '@material-design-icons/svg/filled/power_settings_new.svg?raw'
import reply from '@material-design-icons/svg/filled/reply.svg?raw'
import rocketLaunch from '@material-design-icons/svg/filled/rocket_launch.svg?raw'
import search from '@material-design-icons/svg/filled/search.svg?raw'
import send from '@material-design-icons/svg/filled/send.svg?raw'
import star from '@material-design-icons/svg/filled/star.svg?raw'
import starBorder from '@material-design-icons/svg/filled/star_border.svg?raw'
import stop from '@material-design-icons/svg/filled/stop.svg?raw'
import undo from '@material-design-icons/svg/filled/undo.svg?raw'
import unarchive from '@material-design-icons/svg/filled/unarchive.svg?raw'
import unfoldLess from '@material-design-icons/svg/filled/unfold_less.svg?raw'
import unfoldMore from '@material-design-icons/svg/filled/unfold_more.svg?raw'
import verticalAlignTop from '@material-design-icons/svg/filled/vertical_align_top.svg?raw'
import visibility from '@material-design-icons/svg/filled/visibility.svg?raw'
import refresh from '@material-design-icons/svg/filled/refresh.svg?raw'
import taskAlt from '@material-design-icons/svg/filled/task_alt.svg?raw'
import west from '@material-design-icons/svg/filled/west.svg?raw'
import visibilityOff from '@material-design-icons/svg/filled/visibility_off.svg?raw'
import save from '@material-design-icons/svg/filled/save.svg?raw'
import info from '@material-design-icons/svg/outlined/info.svg?raw'
import keyboard from '@material-design-icons/svg/outlined/keyboard.svg?raw'
import link from '@material-design-icons/svg/outlined/link.svg?raw'
import linkOff from '@material-design-icons/svg/outlined/link_off.svg?raw'
import hourglassEmpty from '@material-design-icons/svg/outlined/hourglass_empty.svg?raw'
import sync from '@material-design-icons/svg/outlined/sync.svg?raw'
import syncProblem from '@material-design-icons/svg/outlined/sync_problem.svg?raw'
import dataUsage from '@material-design-icons/svg/outlined/data_usage.svg?raw'
import darkMode from '@material-design-icons/svg/outlined/dark_mode.svg?raw'
import lightMode from '@material-design-icons/svg/outlined/light_mode.svg?raw'
import extension from '@material-design-icons/svg/outlined/extension.svg?raw'
import warning from '@material-design-icons/svg/outlined/warning_amber.svg?raw'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

// Ranger's binoculars, which Material has no glyph for: drawn after Ranger's
// own mark (work/mega-ranger.html), filled so it takes the text colour as
// the others do.
const binoculars =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
  '<path d="M2 12.5 7 4a1.8 1.8 0 0 1 3.4 1l-1 5.5a5.8 5.8 0 0 0-7.4 2Zm20 0L17 4a1.8 1.8 0 0 0-3.4 1l1 5.5a5.8 5.8 0 0 1 7.4 2ZM11 6a1 1 0 0 1 2 0v3h-2Z"/>' +
  '<path fill-rule="evenodd" d="M6.5 10.1a5.4 5.4 0 0 1 0 10.8 5.4 5.4 0 0 1 0-10.8Zm0 2.2a3.2 3.2 0 0 0 0 6.4 3.2 3.2 0 0 0 0-6.4ZM17.5 10.1a5.4 5.4 0 0 1 0 10.8 5.4 5.4 0 0 1 0-10.8Zm0 2.2a3.2 3.2 0 0 0 0 6.4 3.2 3.2 0 0 0 0-6.4Z"/>' +
  '<path d="M10.6 11.2a1.4 1.4 0 0 1 2.8 0 1.4 1.4 0 0 1-2.8 0Z"/></svg>'

const icons = {
  binoculars,
  data_usage: dataUsage,
  dark_mode: darkMode,
  light_mode: lightMode,
  save,
  info,
  keyboard,
  link,
  link_off: linkOff,
  hourglass_empty: hourglassEmpty,
  sync,
  sync_problem: syncProblem,
  extension,
  warning_amber: warning,
  visibility_off: visibilityOff,
  task_alt: taskAlt,
  refresh,
  west,
  add_comment: addComment,
  archive,
  arrow_downward: arrowDownward,
  arrow_upward: arrowUpward,
  block,
  build,
  layers,
  settings,
  add,
  check,
  chevron_right: chevronRight,
  close,
  code,
  content_copy: contentCopy,
  create_new_folder: createNewFolder,
  delete: deleteIcon,
  dns,
  done_all: doneAll,
  download,
  edit,
  edit_off: editOff,
  error_outline: errorOutline,
  expand_more: expandMore,
  format_list_bulleted: formatListBulleted,
  format_quote: formatQuote,
  keyboard_double_arrow_left: doubleLeft,
  keyboard_double_arrow_right: doubleRight,
  lightbulb,
  logout,
  more_vert: moreVert,
  notes,
  pause,
  play_arrow: playArrow,
  power_settings_new: powerSettingsNew,
  reply,
  rocket_launch: rocketLaunch,
  search,
  send,
  star,
  star_border: starBorder,
  stop,
  unarchive,
  undo,
  unfold_less: unfoldLess,
  unfold_more: unfoldMore,
  vertical_align_top: verticalAlignTop,
  visibility,
}

export type IconName = keyof typeof icons

// Icon is a material icon inlined from its bundled svg, filled with the text
// colour around it. it is decoration: its button carries the label.
export function Icon({ name }: { name: IconName }) {
  return <span className="icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icons[name] }} />
}

// IconButton is a button whose meaning is its icon: the label is its title
// and its accessible name, so it is never unnamed. with a word, the word sits
// beside the icon and the label still names the action.
export function IconButton({
  icon,
  label,
  word,
  className,
  ...rest
}: { icon: IconName; label: string; word?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" title={label} aria-label={label} className={`icon-button${word ? ' with-word' : ''}${className ? ` ${className}` : ''}`} {...rest}>
      <Icon name={icon} />
      {word && <span className="word">{word}</span>}
    </button>
  )
}
