import { HashRouter, Route, Routes } from 'react-router'
import BooksPage from './pages/BooksPage'
import BookPage from './pages/BookPage'
import BookFormPage from './pages/BookFormPage'
import EntryFormPage from './pages/EntryFormPage'

// HashRouter keeps page addresses after a "#", which works on GitHub Pages
// without any server setup.
function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<BooksPage />} />
        <Route path="/books/new" element={<BookFormPage />} />
        <Route path="/books/:id" element={<BookPage />} />
        <Route path="/books/:id/edit" element={<BookFormPage />} />
        <Route path="/books/:id/entries/new" element={<EntryFormPage />} />
        <Route path="/books/:id/entries/:entryId" element={<EntryFormPage />} />
        <Route path="*" element={<BooksPage />} />
      </Routes>
    </HashRouter>
  )
}

export default App
