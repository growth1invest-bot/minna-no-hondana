import Foundation

@main
enum CoreSmoke {
    static func main() {
        let suite = "hondana-native-smoke-\(UUID().uuidString)"
        guard let defaults = UserDefaults(suiteName: suite) else {
            fatalError("cannot create isolated defaults")
        }
        defer { defaults.removePersistentDomain(forName: suite) }

        let firstLaunch = LocalBooks(defaults: defaults, key: "demo-test")
        assert(firstLaunch.load().isEmpty, "first launch must be empty")
        assert(DemoCatalog.search("エッセンシャル").count == 1)
        assert(DemoCatalog.search("9784569858227").count == 1)
        assert(DemoCatalog.search("not-found").isEmpty)

        let book = DemoCatalog.books[0]
        assert(firstLaunch.add(book), "first save must succeed")
        assert(!firstLaunch.add(book), "duplicate must not be added")
        assert(firstLaunch.load() == [book])

        let reopened = LocalBooks(defaults: defaults, key: "demo-test")
        assert(reopened.load() == [book], "reopened storage must retain the book")
        assert(reopened.remove(book))
        assert(reopened.load().isEmpty, "removal must persist")

        defaults.set(Data("broken JSON".utf8), forKey: "demo-test")
        assert(reopened.load().isEmpty, "corrupt data must not crash")
        print("PASS: search, add, deduplicate, reopen, delete, corrupt-data fallback")
    }
}
