import { lazy, Suspense } from 'react'
import { MusicPlayer } from '../common/music-player/music-player'
import { FilmPreview, FilmViewDrawer } from './film'

const About = lazy(() => import('./about').then((m) => ({ default: m.About })))
const Favorites = lazy(() =>
  import('./favorites').then((m) => ({ default: m.Favorites })),
)
const HotkeysView = lazy(() =>
  import('./hotkeys').then((m) => ({ default: m.HotkeysView })),
)
const JamModal = lazy(() =>
  import('./jam').then((m) => ({ default: m.JamModal })),
)
const LowFpsAlert = lazy(() =>
  import('./low-fps-alert').then((m) => ({ default: m.LowFpsAlert })),
)
const Playlists = lazy(() =>
  import('./playlists').then((m) => ({ default: m.Playlists })),
)
const ReportSongModal = lazy(() =>
  import('./report/report-song-modal').then((m) => ({
    default: m.ReportSongModal,
  })),
)
const MusicSearchModal = lazy(() =>
  import('./search/music-search-modal').then((m) => ({
    default: m.MusicSearchModal,
  })),
)
const Settings = lazy(() =>
  import('./settings').then((m) => ({ default: m.Settings })),
)

const PrimaryViews = () => (
  <>
    <FilmPreview poster={true} />
    <FilmViewDrawer />
    <MusicPlayer />
    <Suspense fallback={null}>
      <Settings />
      <About />
      <Favorites />
      <Playlists />
      <LowFpsAlert />
      <HotkeysView />
      <MusicSearchModal />
      <ReportSongModal />
      <JamModal />
    </Suspense>
  </>
)

export default PrimaryViews
