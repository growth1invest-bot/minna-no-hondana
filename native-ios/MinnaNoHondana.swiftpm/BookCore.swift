import Foundation

// Isolated native proof of concept. Never reads the Web app's localStorage,
// Firebase accounts, or the existing production Firestore collections.
struct LibraryBook: Codable, Hashable, Identifiable {
    let id: String
    let title: String
    let author: String
    let isbn: String
}

enum DemoCatalog {
    static let books: [LibraryBook] = [
        .init(id: "demo-1", title: "エッセンシャル思考", author: "グレッグ・マキューン", isbn: "9784761270438"),
        .init(id: "demo-2", title: "人を動かす", author: "D・カーネギー", isbn: "9784422100517"),
        .init(id: "demo-3", title: "嫌われる勇気", author: "岸見一郎・古賀史健", isbn: "9784478025819"),
        .init(id: "demo-4", title: "FACTFULNESS", author: "ハンス・ロスリング", isbn: "9784822289607"),
        .init(id: "demo-5", title: "こうやって頭のなかを言語化する。", author: "荒木俊哉", isbn: "9784569858227")
    ]

    static func search(_ query: String) -> [LibraryBook] {
        let keyword = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !keyword.isEmpty else { return books }
        return books.filter {
            $0.title.localizedStandardContains(keyword) ||
            $0.author.localizedStandardContains(keyword) ||
            $0.isbn.contains(keyword)
        }
    }
}

struct LocalBooks {
    static let defaultKey = "minna-no-hondana.native.demo.v1.books"
    private let defaults: UserDefaults
    private let key: String

    init(defaults: UserDefaults = .standard, key: String = defaultKey) {
        self.defaults = defaults
        self.key = key
    }

    func load() -> [LibraryBook] {
        guard let data = defaults.data(forKey: key),
              let saved = try? JSONDecoder().decode([LibraryBook].self, from: data) else { return [] }
        // Only the app's own demo catalogue is accepted during this prototype.
        let ids = Set(DemoCatalog.books.map(\.id))
        var seen = Set<String>()
        return saved.filter { ids.contains($0.id) && seen.insert($0.id).inserted }
    }

    @discardableResult
    func add(_ book: LibraryBook) -> Bool {
        guard DemoCatalog.books.contains(book) else { return false }
        var saved = load()
        guard !saved.contains(where: { $0.id == book.id }) else { return false }
        saved.append(book)
        return persist(saved)
    }

    @discardableResult
    func remove(_ book: LibraryBook) -> Bool {
        let saved = load()
        guard saved.contains(where: { $0.id == book.id }) else { return false }
        return persist(saved.filter { $0.id != book.id })
    }

    private func persist(_ books: [LibraryBook]) -> Bool {
        guard let data = try? JSONEncoder().encode(books) else { return false }
        defaults.set(data, forKey: key)
        return defaults.data(forKey: key) == data
    }
}
