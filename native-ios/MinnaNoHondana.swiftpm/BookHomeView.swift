import SwiftUI

@MainActor
final class LibraryViewModel: ObservableObject {
    @Published var saved: [LibraryBook] = []
    @Published var status: String = ""
    private let local = LocalBooks()

    init() {
        reload()
    }

    func reload() {
        saved = local.load()
    }

    func contains(_ book: LibraryBook) -> Bool {
        saved.contains(where: { $0.id == book.id })
    }

    func add(_ book: LibraryBook) {
        if local.add(book) {
            reload()
            status = "「\(book.title)」を本棚に登録しました"
        } else {
            status = "登録できませんでした。保存状態をご確認ください。"
        }
    }

    func remove(_ book: LibraryBook) {
        if local.remove(book) {
            reload()
            status = "本棚から削除しました"
        } else {
            status = "削除できませんでした"
        }
    }
}

struct BookHomeView: View {
    @StateObject private var model = LibraryViewModel()
    @State private var query = ""
    @State private var selection = 0

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("画面", selection: $selection) {
                    Text("本を探す").tag(0)
                    Text("自分の本棚").tag(1)
                }
                .pickerStyle(.segmented)
                .padding()

                if selection == 0 {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Image(systemName: "magnifyingglass")
                            TextField("書名・著者・ISBN", text: $query)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .accessibilityIdentifier("bookSearchField")
                        }
                        .padding(12)
                        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 12))
                        .padding(.horizontal)

                        Text("試作版：検索対象は模擬データ5冊です。実APIは未接続です。")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .padding(.horizontal)
                    }
                    List(DemoCatalog.search(query)) { book in
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: "book.closed.fill")
                                .font(.title2)
                                .foregroundStyle(.brown)
                                .frame(width: 32, height: 48)
                                .accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 5) {
                                Text(book.title).font(.headline)
                                Text(book.author).font(.subheadline).foregroundStyle(.secondary)
                                Text("ISBN \(book.isbn)").font(.caption2).foregroundStyle(.secondary)
                            }
                            Spacer(minLength: 6)
                            Button {
                                model.add(book)
                            } label: {
                                Label(model.contains(book) ? "登録済み" : "登録",
                                      systemImage: model.contains(book) ? "checkmark" : "plus")
                                    .labelStyle(.titleAndIcon)
                            }
                            .buttonStyle(.borderedProminent)
                            .disabled(model.contains(book))
                            .accessibilityIdentifier("addBook-\(book.id)")
                        }
                        .padding(.vertical, 6)
                    }
                    .listStyle(.plain)
                } else {
                    List {
                        if model.saved.isEmpty {
                            VStack(spacing: 10) {
                                Image(systemName: "books.vertical")
                                    .font(.largeTitle)
                                    .foregroundStyle(.secondary)
                                Text("本棚はまだ空です")
                                    .font(.headline)
                                Text("「本を探す」で登録してください。")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 36)
                        } else {
                            ForEach(model.saved) { book in
                                VStack(alignment: .leading, spacing: 5) {
                                    Text(book.title).font(.headline)
                                    Text(book.author).font(.subheadline).foregroundStyle(.secondary)
                                    Text("ISBN \(book.isbn)").font(.caption2).foregroundStyle(.secondary)
                                }
                                .swipeActions {
                                    Button("削除", role: .destructive) { model.remove(book) }
                                }
                            }
                        }
                    }
                    .listStyle(.plain)
                    .accessibilityIdentifier("savedBooksList")
                }

                if !model.status.isEmpty {
                    Text(model.status)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .padding(8)
                        .accessibilityIdentifier("saveStatus")
                }
            }
            .navigationTitle("みんなの本棚")
            .onAppear { model.reload() }
        }
    }
}
