import { Route, Routes } from 'react-router-dom'
import { SuggestButton, TopBar } from './components'
import Character from './pages/Character'
import Home from './pages/Home'
import Lab from './pages/Lab'
import Move from './pages/Move'
import MyLab from './pages/MyLab'
import Settings from './pages/Settings'
import Learn from './pages/Learn'

// URLs:
//   /                    characters
//   /lab                 everything you've marked
//   /settings            backup, your punish ladder
//   /:char               movelist (filters live in the query string)
//   /:char/lab           what to lab vs that character
//   /:char/:move         one move, e.g. /king/b3 or /eddy/HSP.3,3,3
//   any page ?as=<main>  show it as that main without changing your saved main
export default function App() {
  return (
    <>
      <TopBar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/lab" element={<MyLab />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/:char" element={<Character />} />
        <Route path="/:char/lab" element={<Lab />} />
        <Route path="/:char/learn" element={<Learn />} />
        <Route path="/:char/:move" element={<Move />} />
      </Routes>
      <footer className="footer muted">
        Frame data from <a href="https://wavu.wiki">Wavu Wiki</a>. Fan-made, not affiliated with Bandai Namco.
      </footer>
      <SuggestButton />
    </>
  )
}
