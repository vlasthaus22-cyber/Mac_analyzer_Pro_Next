# Changelog

## v2.3.25 — 2026-12-07

- Добавлен сброс всех сопоставлений IP коммутатора с физическими адресами и накопленных наблюдений.
- Массовое объединение показывает выполненные, повторно использованные, ошибочные и необработанные циклы. Повторный запуск проверенных источников использует готовый снимок.
- Удаление истории показывает ход работы и обрабатывает связанные записи ограниченными партиями.
- Второй компьютер может автоматически открывать актуальную копию из общей папки, куда первый публикует базу.

## v2.3.24 — 2026-12-03

- Диапазон дат и порог последовательного отсутствия настраиваются в отчёте. Фильтры по модели, производителю, коммутатору и помещению применяются и к XLSX.
- На первом экране аналитики показаны уникальные значения по каждому полю. XLSX разделяет полноту полей и уникальные значения и включает все модели.
- Графики и панели стали компактнее, полные ряды доступны в таблицах.

## v2.3.23 — 2026-12-03

- Адрес заполняется по точному IP коммутатора из текущего SmartRoom. Конфликты остаются открытыми, IP устройства при точном MAC берётся из SmartRoom, а помещение берётся из строки конкретного устройства.
- Добавлены полные XLSX для анализа без записи, списка «Без помещения», активного Final и накопленного списка уникальных MAC только из файлов от сетевиков.
- Отчёт длительного отсутствия использует шесть последовательных файлов. Чтение JSON ускорено, отдельная база и папка автосохранения могут быть отключены.

## v2.3.22 — 2026-12-01

- Полный импорт сразу читает заголовок, проверяет содержимое потоково и переносит все проверенные блоки по одному снимку за транзакцию. Статус показывает этапы чтения, проверки и записи.
- Полная копия базы сохраняет отметки месячных архивов. После переноса старые месяцы остаются исключены из новых месячных выгрузок, а их снимки и история остаются в рабочей базе.
- Добавлены инструкции по ежемесячной работе, резервному копированию и переносу на другой компьютер.

## v2.3.21 — 2026-12-01

- Подключённые файлы архивов открываются в аналитике автоматически в том же профиле браузера. Отключение файлов сохраняется между сеансами.
- Кеш истории, сводки и статистики учитывает точный набор видимых снимков и источник каждого архивного снимка. График общего числа устройств появляется из метаданных до расчёта сравнения.
- Сверка файла в ранее разрешённой папке данных выполняется после открытия рабочей базы. Существующий активный снимок сохраняется при добавочном импорте.
- Графики стали крупнее. Тренды показывают даты, добавления и отсутствия видны в соседних столбцах, для каждой диаграммы доступны точные значения и полные подписи в таблице.

## v2.3.20 — 2026-12-01

- Предпросмотр архивов читает заголовок без полного обхода и сохраняет для аналитики только нужные разделы. При запуске обычные снимки проверяются по ключам блоков, а вспомогательные операции выполняются после первого экрана.
- В отчёте отсутствующих MAC доступны период, комментарии по MAC и экспорт XLSX. Указаны последний Main с устройством и первый последующий Main без него.
- Дашборд отдельно показывает накопительное число уникальных MAC, замеченных в Main, и число в последнем доступном Main.

## v2.3.19 — 2026-11-27

- Архив снимков за период сохраняется в файл. Аналитика подключает выбранные файлы архивов для просмотра.
- Отчёт «MAC вне последних пяти Main» показывает последнюю запись устройства и число снимков без его MAC.
- SmartRoom автоматически выбирает явно подписанную колонку «SmartRoom ID локации».
- При повторном сравнении готовый индекс проверяется до обхода предыдущих снимков. Ход расчёта виден сразу.

## v2.3.18 — 2026-11-25

- «Архивировать и убрать из аналитики» скрывает снимки после успешного сохранения. Новые снимки сразу доступны в аналитике.
- «Показать все локальные архивы» подключает снимки и связанную историю для просмотра. Снимки объединяются по стабильным ID, рабочая база продолжает использовать свой активный Final.
- Проверка блоков снимков выполняется при копировании в локальный архив. Повторная сверка обнаруживает изменения базы во время записи.
- JSON-экспорт объединяет небольшие фрагменты в блоки перед записью на диск. Неполный снимок вызывает ошибку экспорта.

## v2.3.17 — 2026-11-24

- Main определяет состав Final в стандартном режиме. SmartRoom дополняет его по точному MAC, включая однозначное совпадение с дополнительным MAC из сопоставленного столбца. Противоречия адресов и помещений попадают в диагностику.
- Полный адрес SmartRoom имеет приоритет. Подстановка по точному IP коммутатора дополняет отдельный этаж при согласующихся данных. Исторический подбор требует подтверждения несколькими Final.
- Встроенный IEEE-справочник сохраняет источник определения производителя для MA-L, MA-M и MA-S. Проверены правила обучения производителя и модели и сохранение исходных значений.
- В аналитике доступны статусы, полный список «Без помещения», изменения по устройствам и хронология MAC. В хронологии помещений работает поиск по названию, адресу и SmartRoom ID. Совпадающие записи помещения без ID объединяются с единственным подтверждённым ID.
- Inventory показывает последнюю запись при поиске точного MAC и позволяет открыть остальные записи. При изменении колонок в массовой очереди выбранная пара остаётся раскрытой.
- Отчёт TXT уточняет область расчёта и показывает счётчики совпадений MAC и конфликтов местоположения.

## v2.3.16 — 2026-11-22

- Карточка «Без помещения» и список устройств используют последний успешный Final при любой выбранной паре сравнения.
- Топ-10 производителей учитывает устройства выбранного статуса. Подпись показывает, сколько устройств попало на график.
- Отчёт TXT отдельно сверяет последний Final, выбранный снимок и график производителей.
- После создания архива отображается отметка с датой и временем. Она сохраняется после перезапуска. Отмена и ошибка записи сохраняют предыдущую успешную отметку.

## v2.3.15 — 2026-11-22

- Full current-Final cards, occupancy, topology and exports no longer use the selected comparison-status roster. Status vendor charts retain their own aggregate; field-change and absence charts retain the complete comparison.
- Missing-room counts and paged details use the empty Final Room field, including records with a known SmartRoom location ID. Invalidated derived caches for the revised rule.
- Added a local, previewable TXT bug report with chunked Final reconciliation, exact comparison-list totals, numeric source-stage counters and bounded error types. Imported records, identifiers, source names, filter values and error messages are excluded.
- Prefer a full physical address over its floor fragment; wrap addresses in standard device detail tables. Verified the photographed SmartRoom column layout and separate location/device IDs.

## v2.3.14 — 2026-11-21

- Additional Main/SmartRoom source fields require an explicit checkbox, start unmapped, and are excluded from import when disabled. Legacy batch plans are filtered before validation.
- Manual column selection reassigns a previously used column with a visible notice; the custom-field picker no longer writes an accidental undefined mapping.
- Added a documented database/ transfer folder; JSON files are ignored by Git and are not packaged into releases.

## v2.3.13 — 2026-11-20

- Manual batch start prepares and validates pairs directly from selected files, with confirmation, visible errors and duplicate-click protection.
- Separated ordinary file and directory pickers; locked batch inputs during queued/executing runs.
- Room is a primary SmartRoom control. Main/SmartRoom/DDIO source and mapping panels use three compact columns without scrolling primary fields.
- Added direct-start Chrome regression for cancel, duplicate clicks, exact enrichment and 1024/1600 layouts; archive analytics regression verifies historical changes without inflating the active Main count.

## v2.3.12 — 2026-11-20

- A single SmartRoom physical-address column is now selected in the primary Address control, including its mapping recommendation. Explicit separate Address and Physical Address columns remain separate.
- Added SmartRoom schema audit regressions for reordered columns, separate device/room IDs, full location addresses, JSON preservation and no-expansion behavior; added a dedicated Chrome UI scenario.

## v2.3.11 — 2026-11-20

- SmartRoom mapping exposes nine primary fields with expandable optional controls and recognizes room-address and room-ID aliases.
- Batch review offers one action to confirm all valid pairs. No-expansion is selected at startup; expansion requires an explicit selection.
- Room assignment accepts a known room name or SmartRoom ID. Dashboard details and bounded missing-room pages share the criterion; analytics caches are invalidated.
- Analytics names its source and active filtering. MAC returns preserve the last observed device and are labelled separately from first appearances.
- Documented actual merge, analytics and chronology behavior in docs/ANALYTICS_LOGIC.md; added a 12,000-Main/15,000-SmartRoom regression.

## v2.3.10 — 2026-11-19

- SmartRoom keeps the complete imported address, including city, street, building and floor. Recognized location paths no longer turn a floor into a room, and complete SmartRoom addresses can repair an existing matching address fragment.
- The Devices card opens a paged list of distinct Main MACs. Detailed chart aggregates deduplicate MACs, and the Without Room card and its list both require an actual room name.
- MAC chronology shows candidate details immediately, counts ambiguous observations as observed snapshots, and uses a compact grid. Disappearance/return details include the preceding source and device values in the same dialog.
- Local archives can be included in analytics with one action while preserving the active snapshot and stable record IDs. Unchanged folder backups are skipped on restart, and full historical validation runs after the stored data appears.
- User-facing Final labels now say “снимок объединения”. The temporary file tool is named “Объединение файла без сохранения в историю”.

## v2.3.9 — 2026-11-12

- Dashboard shows distinct MAC addresses from the selected Main file separately from Final analytics. Room counts use the same assignment rules as the drilldown.
- Full location paths survive import and enrichment. Analytics and MAC history can display addresses inferred from repeated switch-IP evidence.
- Device history opens in a dialog with before/after Final values. Database tools are grouped, and the external notifications button was removed.
- Read-only file enrichment fills missing fields from the local catalog and rules without saving the file, the result, or history.

## v2.3.8 — 2026-11-11

- The Dashboard drilldown lists one row per changed device with aligned columns, the full recorded location, and expandable before/after field values.
- Room history shows a paged chronology with per-snapshot counts and one selected snapshot card for the equipment and changes.

## v2.3.7 — 2026-11-11

- Database transfer controls now clearly download and load the portable `.madb.json` database; choosing the same JSON file again works without refreshing the page.
- Full database JSON export streams directly to a user-selected file and never creates a full-size in-memory Blob. Import remains token-streamed and restores records in bounded batches.
- Removed the local completion-notification log and its IndexedDB writes. Explicitly opted-in Email, Telegram and Slack summary delivery remains available.
- Analytics uses compact charts with shorter axis labels and full values in tooltips. Additional Dashboard charts and change tables can be expanded when needed.
- Verification: full release checks, release-readiness matrix and portable package verification.

## v2.3.6 — 2026-11-11

- Distribution fix: the stable release now provides the complete verified application as one downloadable ZIP, alongside the standalone HTML and Windows host.
- No application behavior changed from v2.3.5; this release makes the already verified full package directly downloadable without assembly steps.
- Verification: full release checks and artifact hashes.

## v2.3.5 — 2026-11-11

- Dashboard counters now distinguish the active Final and count unique MAC addresses rather than cumulative Inventory rows or repeated snapshot observations.
- Analytics deduplicates repeated MAC rows for device and room-coverage counts; legacy `physicalAddress` values fill the single visible Address field.
- Normalization no longer turns a comma-separated `address` into a room hierarchy. Explicit `location`/`locationPath` and legacy paths in the `room` column retain their hierarchy behavior.
- Search results include a streaming Excel/XLSX export of the complete current filter, split across sheets when needed.
- Analytics trend and presence charts are shorter and more compact.
- The portable database guide identifies the `.madb.json` backup format and explains that the active browser database remains in IndexedDB.
- Verification: full `pnpm check` passed (including Python 199/199, Windows host runtime and verified portable ZIP); Chrome browser smoke passed; release readiness passed at 188/188 (100%).

## v2.3.4 — 2026-11-10

- Inventory virtualization now listens on the actual scrollable table host, so pages larger than 50 rows can scroll past the first 20 rendered rows.
- Inventory separates `address` (Адрес) and `physicalAddress` (Физический адрес); physical address is visible by default and appears in single-file analysis results.
- Existing default column settings migrate to show the physical-address column while explicitly renamed/hidden custom columns keep their choices.
- Verification: full release checks and Chrome browser smoke.

## v2.3.3 — 2026-11-10

- Enrichment repairs duplicate internal IDs deterministically and retains conflicting source IDs for diagnostics instead of aborting the Final.
- Cancel now aborts the atomic Final write transaction and preserves the prior active snapshot.
- Single-file analysis results page through the complete stored device roster instead of showing only the first 20.
- Full release includes autonomous HTML, Windows host, source, docs, reference data, tests, instructions, and SHA-256 checksums.
- Verification: full Node test suite, lint, syntax checks, portable build, artifact check, and release archive check.

## v2.3.2 — 2026-11-10

- Release ZIP uses deterministic DEFLATE compression for compressible files, while storing already-compressed files unchanged. This reduces the complete package from about 41 MB to about 22 MB without omitting files.
- ZIP verification now validates both stored and DEFLATE entries, including decompressed byte length and CRC.
- The complete release package retains all 358 entries, including the autonomous HTML, Windows host, sources, docs, reference data, and tests.

## v2.3.1 — 2026-11-10

- The global Cancel button now interrupts more active tasks, and cancelling enrichment completes cleanly without leaving an error banner or partial Final data.
- Saved-Final search now displays room, address, and physical address in separate columns. It no longer presents one field as a fallback for another.
- Enrichment results report how many manufacturers and models were filled by local OUI, known-model/MAC5, text, or similar-device detection. Model inference remains evidence-based and does not invent a model when local rules and Final history have no unique match.
- Regressions cover cancellation through the visible progress button, separate address fields, and the full local vendor/model pipeline.
- Full `pnpm check`, browser smoke, release-readiness, and release archive verification passed.

## v2.3.0 — 2026-11-10

- Analytics charts and KPI cards use a more compact layout to reduce scrolling.
- Settings for database transfer, OUI, manufacturer/model detection, vendor lookup, historical enrichment, IP-to-address rules, and MAC model rules can be expanded only when needed.
- The Guide now explains where the active IndexedDB lives, how to export and restore portable `.madb.json` backups, where legacy SQLite files are commonly stored, and how to import `mac_analyzer_settings.json`.
- IP-to-physical-address mapping tables constrain long values to compact columns while keeping the full value available on hover.
- Full `pnpm check` and release-readiness checks passed; the complete isolated browser smoke finished with `ok: true`, including repeated batch runs, two-/three-file comparisons, analytics, archive transfer, and restart recovery.

## v2.2.0 — 2026-11-09

- Optional Windows host imports a local IEEE OUI CSV/TXT reference into its own SQLite reference mappings at startup, using content hashes for idempotence and preserving custom/learned rules.
- When served by the loopback host, the OUI panel can explicitly copy its reference/builtin mappings into the current browser profile in bounded pages; only rules previously copied from that host source may be refreshed.
- Legacy root `oui.csv`/`oui.txt` files move safely to `data/reference`; conflicting destinations are kept without overwriting either copy.
- Packaged Windows host smoke covers 3-, 4-, and 5-byte OUI reference assignments, Unicode paths, host startup/shutdown, and health.
- Dashboard room-membership timeline reduces retained memory by reusing bounded compact roster rows.
- Main import preserves separate devices when a shared MAC conflicts with a stronger Device ID, records the conflict, and marks truncated alternatives. Bounded-memory imports, atomic DataClone/OOM failures, and dismissible error banners have browser and regression coverage.
- Theme smoke measures computed WCAG AA contrast in both themes and checks IndexedDB restoration against conflicting local preference.
- Native directory reauthorization uses a trusted user gesture and the original browser `requestPermission()` API.
- Full source-to-web parity audit: 188/188 requirements fully verified; 188/188 code/test covered; no open items.
- Release checks passed: portable HTML/worker, packaged Windows host/runtime, full Node/Python suites (199 Python tests), and verified 356-file ZIP.

## v2.1.0 — 2026-11-03

- Vendor lookup now accepts only explicit full-MAC formats and rejects malformed text before cache or network access. Loopback diagnostics also validates the vendor and notification settings APIs, including disabled-by-default state and secret-field exclusion; regressions cover both contracts.

- Telegram delivery now checks the Bot API JSON `ok` result instead of treating every HTTP 200 as a sent message; unsuccessful and malformed provider responses are reported as delivery failures.

- Slack webhook delivery now requires its documented plain-text `ok` response; HTTP 200 error text is reported as a failed delivery.

- Optional-host diagnostics now validate the required identity and timestamp fields in paged device and history responses and the complete metadata shape for snapshot pages; malformed records are reported as failed diagnostics.

- Added local JSON backup and restore for workspace view, search, pagination, and sorting preferences through the optional loopback host. Restore keeps the imported backup and applies normalized workspace preferences without replacing device records.

- The date-range history summary Top MAC rows now open the selected device MAC history; focused tests cover safe rendering, address normalization, click behavior, and error handling.

- Updated the optional MACLookup provider to its documented canonical endpoint without a trailing slash. Its JSON `success:false` and `found:false` responses are now treated as misses; regressions assert the exact MACLookup and PyQt-compatible mac2vendor URLs and response forms.

- Added loopback-only SQLite maintenance for the optional host copy: integrity check, `PRAGMA optimize`, and opt-in `VACUUM` guarded by a successful integrity check and a separate user confirmation. Reports bounded record counts and before/after sizes; it does not touch browser IndexedDB or the active Final. Store, HTTP security, UI wiring, and API documentation regressions cover the flow.

- Inventory selection now retains only device IDs across pages. Selected-row copy reloads the records from IndexedDB in bounded groups of 250 and emits them through the existing TSV stream, avoiding a second in-memory copy of every selected device.
- Analytics now keeps `coverage.uniqueVendors` synchronized with the exact known-vendor total when Dashboard ranking aggregates are applied. The regular collector computes the same count without materializing intermediate key arrays; regressions cover aggregate, high-cardinality, and unknown-vendor cases.
- Full `pnpm check` passed after both XLSX shared-string memory reductions. Portable HTML/worker compiled, Windows host build and runtime passed, the 315-entry ZIP verified, and all Node and 78 Python integration tests passed. Release readiness remains at 47/188 fully verified; browser smoke was not run.
- XLSX preview and analysis now read the workbook sheet catalog before constructing the compact shared-string table, so transient workbook/relationship XML strings do not overlap with the retained shared-string index. A focused regression locks the sequencing in place; #550 remains partial until remaining source-array paths and browser performance checks are verified.
- XLSX shared strings now decode directly from each bounded `<si>` element; two per-entry wrapper `replace()` allocations were removed while rich text and phonetic run semantics remain covered by importer regressions.
- Full `pnpm check` passed after the stream-only adapter hashing, XLSX rich-text allocation, and imported-history key namespace fixes: syntax, ESLint, the 188-row parity registry, portable HTML/worker, Windows host build/runtime, and release ZIP verification (315 entries). The complete Node suite passed 1,667/1,667 and all 78 Python tests passed. Packaging dependencies were installed in a separate local virtual environment after the default Python lacked the pinned versions. Browser smoke was not run; release readiness remains blocked at 47/188 fully verified.
- Stream-only CSV/TSV/TXT and arrayBuffer-only JSON now use the same bounded row-batch path for preview and full processing across single-file analysis, enrichment, multi-file comparison, OUI, and IP-mapping imports. This prevents a truncated preview from being treated as the complete source and avoids retaining a full parsed table where the batch reader is available. Capability regressions cover stream-only text, arrayBuffer JSON, and unsupported no-slice workbooks.
- Source-key hashing now also accepts the arrayBuffer-only JSON adapter used by that batch reader. Its unavoidable whole-file allocation is included at the actual declared size in heap preflight, then checked against the returned byte length before digesting in bounded hash updates; short, oversized, and pre-aborted reads are covered.
- XLSX shared rich-text cells now decode runs sequentially instead of retaining both a full regex-match array and a second decoded-fragment array. A 20,000-run fixture checks the exact resulting cell text.
- Imported SQLite load summaries and ordinary source-history rows now use separate internal key namespaces, preventing a source filename like `legacy-load:7` from hiding one load depending on processing order. Regression covers both record orders.
- CSV/TSV/TXT import now reads sized `stream()`-only sources in bounded chunks when `slice()` is unavailable. It emits fixed row batches, preserves progress and quoted-delimiter semantics, bounds preview rows, rejects dishonest sizes, and avoids full-file `arrayBuffer()` allocation.
- Mass-merge preparation no longer copies a supported-file roster before creating preview results. It scans array-like FileList inputs directly and keeps accepted-file ordering, progress indexes, and the three-worker preview limit.
- Manual mass-merge reassignment now builds its unmatched-file result in one direct pass, avoiding intermediate flattened and filtered copies of large SmartRoom/DDIO rosters.
- Replacing a file during a single-file or two-file preview now aborts the previous read and discards stale results; preview loading disables actions that would otherwise use the old selection.
- Single-file XLS/XLSX previews now return their sheet catalog with the selected sheet, so browser File selection parses workbook metadata once instead of scanning the ZIP/workbook catalog in a separate pass.
- Final-каталог UI теперь получает компактные summary по курсору: вместо каждого полного snapshot metadata объект удерживает только поля каталога и имена source files. Диагностика, списки ролей и прочие расширения остаются в IndexedDB и доступны через полный API; regression проверяет точные значения, source-name поиск и сохранность исходной записи.
- Если запись Final после одиночного анализа завершается ошибкой, уже сохранённый полный отчёт анализа остаётся в истории и доступен для потоковых CSV/JSON экспортов; статус различает ошибку Final и последующего связывания/обновления интерфейса. Добавлены wiring-regressions на доступность полного экспорта до записи Final и сохранение отчёта при ошибке.
- Dashboard сравнение Final выбирает baseline/comparison линейными проходами по metadata вместо полного sort/filter с несколькими копиями массива; регрессии сверяют результат с прежней логикой на датированных, legacy и граничных случаях, а тест на 100 000 снимках запрещает временные sort/map/filter массивы.
- Постраничный поиск истории OUI/моделей теперь одним проходом считает точный total и выбирает страницу с ограниченным fallback для последней страницы, без полной копии отфильтрованных записей. Размер страницы ограничен 1 000 строками.
- После построения истории OUI/моделей UI освобождает внутренние Maps аккумулятора до рендера и также очищает их при ошибке перестроения; итоговый отчёт остаётся независимым.
- Подсчёт числа Final на OUI/MAC5 больше не создаёт временные `Set` уникальных ключей на каждый текущий снимок: записи используют внутренний ordinal, который удаляется из готового результата.
- Построение истории для UI потребляет внутренние агрегаты по мере создания результирующих строк, чтобы исходные `Map` не удерживали весь набор одновременно с отсортированным UI-результатом; внешние вызовы без `consume` остаются неразрушающими.
- Fallback для источников без slice теперь использует потребляющий пакетный reader, поэтому уже выданные строки освобождаются сразу; arrayBuffer-only JSON использует тот же проверяющий JSON-парсер для полного импорта, пакетной обработки и preview. Прогресс, отмена и лимит heap сохранены; первоначальный буфер такого источника и browser memory smoke остаются ограничениями.
- ArrayBuffer-only JSON больше не может обойти лимит файла и heap резерв через отсутствующий или заниженный `size`: источник без известного размера отклоняется до выделения буфера, а после чтения сверяются реальные байты и память на разбор/материализацию. Regression проверяет batch/full/preview пути с заниженным размером и ранний отказ неизвестного размера.
- Поиск переходов MAC прекращает чтение чанков Final сразу после первого устройства, совпавшего и с MAC, и с активными фильтрами; это сохраняет точную хронологию и не сканирует остаток каждого snapshot без необходимости.
- Применение локальных OUI/MAC-prefix правил к активному Final ставит IndexedDB lookup-и префиксов партиями по 250 на индекс, вместо очереди на весь chunk; после чтения освобождаются исходные key Sets.

## v2.1.0-beta.3 — 2026-10-28

- Опубликована обновлённая промежуточная сборка текущей ветки с улучшенными SQLite snapshot indexes, потоковой проверкой повторных Final, bounded snapshot pages и соответствующими миграционными регрессиями.
- Проверка `node scripts/check.mjs` прошла: syntax, ESLint, 188 строк parity registry, portable HTML/worker, Windows host build/runtime, полный ZIP, Node tests и 78 Python integration tests. Browser smoke не выполнялся; parity подтверждён полностью для 47/188 требований, ещё 141 пункт открыт/частичен.

## Проверка parity — 2026-10-22

- Импорт SQLite теперь переносит журнал приложения как legacy-наблюдения. Запрос читает только `id`, `action` и `created_at`; содержимое `details` остаётся в исходной базе. Известные категории сохраняются, неизвестные обобщаются. Регрессии проверяют полный путь через импортёр, IndexedDB-поиск и безопасный рендер.
- После импорта временная SQLite-копия сохраняется только если файл очереди нельзя перенести в IndexedDB напрямую и его нужно позже восстановить из исходной базы. Импорты без таких файлов удаляют временную копию и устаревшие namespace-ссылки; проверено отдельно для встроенного queue-файла и для отсутствующих/полностью встроенных файлов.
- Streamed SQLite/portable import объединяет до 2 000 последовательных обычных записей перед одной IndexedDB staging-транзакцией. Это уменьшает число транзакций до четырёх раз для 500-строчных событий; большие вложенные chunk-записи, inline queue-файлы и snapshot-чанки сохраняют исходные границы. Регрессия сравнивает число транзакций при разных размерах входных страниц.

- SQLite importer получил сквозную regression на 2 005 `resolved_device_inventory`-устройств: production mapping записывает полный набор в disposable IndexedDB и проходит курсорные границы 2 000/5, сохраняя поля первой и последней записей.
- SQLite `mac_history` теперь также покрыта сквозной регрессией на 501 событии: importer и IndexedDB проходят границу пакета 500, а курсорное чтение возвращает все события и точные крайние записи.
- Массовый CSV/XLSX экспорт многопарного сравнения теперь разбирает каждый входной файл один раз и сохраняет дедуплицированный результат во временный IndexedDB stage. Для каждой направленной пары загружаются только два набора, постранично; временные данные очищаются и при отмене/ошибке. Это убирает до 90 повторных разборов файлов в экспорте для десяти источников.
- Потоковый staging подключён к анализу файлов из импортированных расписаний: большие файлы больше не проходят через полный массив только из-за фонового запуска. Wiring и disposable IndexedDB regressions проверяют stage, Inventory plan, порядок сохранения, полный roster из 501 устройства и очистку временных записей. Полный `pnpm check` прошёл: 1 442 Node-теста, 54 Python-теста, ESLint, portable HTML/worker, Windows host build/runtime и ZIP verifier (279 файлов). HTML — 9 133 325 байт, SHA-256 `AF0DBFC87A6C73C6FEBDB7E91E556FB26D63E66374F4C597B6E21A71941B6C3E`. Browser smoke пропущен в согласованном code-only режиме; readiness остаётся 45/188.
- Фоновое одиночное расписание показывает монотонные этапы от hashing до сохранения Final; пакетные callbacks обновляют счётчики устройств и событий History. Wiring-regression проверяет диапазоны этапов. Полный `pnpm check` после изменения прошёл: 1 442 Node-теста, 54 Python-теста, ESLint, portable HTML/worker, Windows host build/runtime и ZIP verifier (279 файлов). HTML — 9 136 113 байт, SHA-256 `169331CFD881CB7D05BA24129120ABCBBBB33949F2B92C7CAA0AF67792194C06`. Readiness остаётся 45/188; browser smoke пропущен в согласованном code-only режиме.
- Исправлена шкала длительного одиночного анализа: этапы обогащения, сводки, Inventory и записи анализа/Final идут вперёд без отката, сохранение показывает выполненные блоки и события History. Полный `pnpm check` прошёл: 1 441 Node-тест, 54 Python-теста, portable HTML/worker, Windows host build/runtime и ZIP verifier. Browser smoke пропущен по согласованному code-only режиму; readiness остаётся 45/188.
- Полный `pnpm check` после перехода staged single-file Inventory comparison на постраничные кандидаты прошёл: 1 441 Node-тест, 54 Python-теста, portable HTML/worker, Windows host build/runtime и ZIP verifier (279 файлов). HTML — 9 128 201 байт, SHA-256 `1EC8980A50A4772F04F752BD98A19DADE015289C0479E0A0A793C37D06C61132`; ZIP — 35 668 594 байта, SHA-256 `1AEEDC0E1718AEBBD0F0F6B395D18DB75864080F08680CD4AE5E542B575EFB09`. Browser smoke пропущен в code-only режиме; readiness остаётся 45/188.
- Завершено накопление Inventory-кандидатов для streamable single-file пути: сравнение идёт страницами по 250 устройств, разрешённые IDs/MAC записываются обратно в stage, компактный History event plan сохраняется в scratch и атомарно применяется в `saveFinal`. История/Final не держат полный список Inventory-кандидатов в памяти.
- Полный `pnpm check` после уплотнения Inventory-кандидатов прошёл: 1 439 Node-тестов, 54 Python-теста, portable HTML/worker, Windows host build/runtime и ZIP verifier (279 файлов). HTML — 9 125 764 байта, SHA-256 `66773E50A5425459F6D5F119D1E02420AF349ADF2A641234F50E0C344B26A4B2`; ZIP — 35 654 181 байт, SHA-256 `C599E10DA2904B34060307E0276F676D9C0F24E24C1795202AEAEF82598C8E0E`. Browser smoke не запускался по code-only режиму; readiness остаётся 45/188.
- Потоковое сравнение одиночного файла с Inventory освобождает исходные полные записи после построения identity index: оставляет только поля идентичности, сравнения и MAC provenance, а временный набор ID очищает до прохода Final. После последнего чанка очищаются candidate array и token index.
- Повторный полный `pnpm check` после добавления прогресса и отмены между страницами прошёл: 1 439 Node-тестов и 54 Python-теста, portable build/worker, Windows host build/runtime и ZIP verifier (279 файлов). Проверочный HTML — 9 122 928 байт, SHA-256 `7EC7A4895F7EF26F5D1067DCF9BDFB1EED0A50893A17EFC5ED3749DF00EAF72B`; ZIP — 35 647 011 байт, SHA-256 `F94D3C4817D9F0457E4B6D89CB014EEC744958C67846E7DC53ECC38329EACF6B`. Browser smoke остаётся открытым в code-only режиме; readiness 45/188, релиз не опубликован.
- Для долгих сводки и сравнения одиночного файла с Inventory добавлен прогресс по страницам и отмена между пакетами.
- Кодовый checkpoint: `pnpm check` прошёл после потокового сохранения single-file результата: ESLint, реестр 188 пунктов, portable HTML/worker, Windows host build/runtime, 1 439 Node-тестов, 54 Python-теста, ZIP verification (279 файлов). Проверочный HTML — 9 121 876 байт, SHA-256 `F30D13C6A2F6D18C2008BF6F9CA8A8414492B81DFDFABA87959524D1686C8A9C`; ZIP — 35 642 545 байт, SHA-256 `950DE1E21CE508EA5EF0AE27396D173D541BA1DB89C415B46253469ED4D0B572`. Browser smoke пропущен в согласованном code-only режиме. Readiness — 45/188; релиз не опубликован, 143 пункта остаются открытыми.
- Streamable анализ одиночного файла больше не собирает весь список повторно после enrichment: сводка, запись истории анализа, сравнение с Inventory и сохранение Final проходят пакетами через IndexedDB staging. Экспорт становится доступен после успешного сохранения и читает полный набор из блоков; comparator пока удерживает найденные Inventory-кандидаты, поэтому bounded-memory пункт остаётся частичным.
- Управление копиями Final в SQLite optional host теперь поддерживает выбор всех или отдельных копий на текущей странице и последовательное удаление отмеченных снимков вместе со связанными History. Каждое удаление остаётся отдельной транзакцией; при частичной ошибке UI перечисляет оставшиеся копии.
- Ускорено адаптивное хранение номеров исходных строк при дублях: разреженные префиксы больше не пересжимаются на каждом номере длинного последовательного хвоста. Проверка сжимает список только на растущих степенях двойки и переключается на диапазоны, когда они действительно экономят память.
- Закрыто поведение MAC-хронологии: предыдущие известные поля восстанавливаются через неполные снимки, а повтор того же значения не создаёт ложное изменение; добавлены ссылки на проверки persistence, рендера и wiring.
- Закрыт MAC churn flow: переходы рассчитываются по всем выбранным снимкам, детали учитывают Dashboard-фильтры, а список поддерживает точный поиск и пагинацию; кодовый набор прошёл (276/276).
- Закрыта хронология помещений: вычисление полного изменения использует подтверждённое сравнение двух Final, а список деталей показывает полный состав комнаты и категории изменений.
- Закрыта диаграмма отсутствующих: KPI, vendor chart и список деталей сверяются с одним сравнением; смена MAC при неизменном persistent ID не создаёт ложное отсутствие.
- Закрыто отображение MAC-хронологии: неполные Final продолжают предыдущее известное состояние, а подсветка отмечает только реальные изменения.
- Исправлено повторное сохранение Inventory в optional SQLite host: новые источники, происхождение полей, custom fields и конфликты теперь добавляются с дедупликацией, а известные метаданные не перезаписываются. Проверка лимита 256 КиБ после объединения откатывает весь пакет при превышении; regression подтверждает, что предыдущие данные остаются целыми.

## Проверка parity — 2026-10-22

- Одиночный анализ адаптивно хранит последовательные ссылки диапазонами, а разреженные — обычным списком, чтобы повторяющиеся записи одного устройства не раздували результат. Предпросмотр показывает диапазон; CSV выводит прежние точные номера порциями, а JSON потоково выдаёт прежний массив `sourceRows`. Старые сохранённые анализы тоже читаются.
- Потоковые Dashboard-проходы теперь нормализуют фильтры один раз и повторно используют matcher для каждой строки; история, churn/trends, выбранная пара, temporal analytics, history search и room rosters больше не пересоздают filter settings на каждом устройстве. Worker-клиент создаёт проекцию и match flags за один проход чанка.
- SQLite migration теперь вычисляет SHA-256 во время обязательного постраничного копирования в SQLite-WASM: большой исходный файл больше не читается целиком вторым проходом. Интеграционная регрессия на реальной SQLite проверяет исходный namespace hash и точный объём чтения; обновление прогресса ограничено пакетами около 256 КиБ, чтобы не тормозить импорт.
- Зафиксирован контракт потокового импорта SQLite-WASM: сначала парсер получает отдельные 32 байта заголовка, затем исходные страницы целиком. Регрессия проверяет точные байты обоих блоков и восстановление нулевого page count; реальный SQLite-WASM импорт и полный `pnpm check` прошли.
- Потоковый архивный импорт пропускает отдельное IndexedDB-чтение перед каждой staging-записью. Регрессия на 500 settings подтверждает ноль `get()` на staging-store; составной primary key по-прежнему отклоняет дубли, а проверки фиксируют отказ и очистку архива.
- Отмена SQLite-импорта теперь передаётся в поток копирования страниц: незавершённая при отмене страница отбрасывается, следующие страницы не читаются, временная SQLite IndexedDB удаляется. Добавлена сквозная регрессия отмены до открытия SQLite.
- SQLite row mapper формирует ограниченные порции до 500 строк вместо 128: для большой базы это уменьшает число промежуточных batch-событий примерно в 3,9 раза при сохранении верхней границы памяти. Тест проверяет точное число порций и максимальный размер.
- SQLite migration получил сквозную регрессию на 10 000 лениво сгенерированных settings rows через production mapper и disposable IndexedDB: проверяются первый/последний значения, точное число записей, отсутствие пропущенных строк и сохранение пустого active Final.

- Сводка одиночного анализа собирает уникальные MAC, заполненность пяти полей и рейтинги производителя/модели/помещения одним проходом вместо девяти проходов по всем устройствам; точные итоги, placeholder и сортировка закреплены существующими regressions.

- Нормализация пустых списков альтернативных MAC и possible IP больше не создаёт временный dedupe Set; тест подтверждает отсутствие аллокации, а существующие правила лимитов и дедупликации сохранены.

## Проверка parity — 2026-10-22

- Strong identity unmatched fast path больше не выделяет пустые candidate Map/ambiguity Set; alternate-MAC visitor создаёт dedupe Set только при первом валидном алиасе и не копирует список legacy-полей. Regression запрещает Map и Set на 1 000 незнакомых strong-ID кандидатах, существующие тесты сохраняют неоднозначность и дедупликацию алиасов.

- Постраничное сравнение нескольких файлов пропускает уже посчитанные строки без генерации их подробных изменений; детали строятся только для выбранной страницы. Regression проверяет страницу со смещением 600 на 1 205 изменённых устройствах и счётчиками чтения полей подтверждает, что пропущенные строки не материализуют детали.
- Production DDIO enrichment spill-ит MAC/Device ID evidence в IndexedDB пакетами входных строк и загружает только совпадения текущей страницы Final; временные записи удаляются вместе со staging после commit. Regression сравнивает 502 строки, пересекающие две страницы spill, с полным array-reference и проверяет известный IP, объединённые advisory IP и cleanup.
- Production DDIO target-фильтр больше не строит отдельный полный набор MAC/Device ID: он разрешает ключи до 500 входных строк по staged IndexedDB identity index и агрегирует только совпавшие адреса. Проверки подтверждают отсутствие обхода полного Final и совпадение с array-reference.

## MAC Analyzer Pro Next 2.1.0-beta.1 — 2026-10-21

- Уточнены подпись и пояснение приоритета исторического обогащения: переключатель явно описывает замену менее уверенного текстового или похожего определения; поля исходного файла и локальные OUI/MAC5 правила сохраняются.
- Добавлен сохраняемый профиль порядка исторического обогащения `PyQt`/`Web`, чтобы выбирать соответствующий эталону порядок перед локальными OUI/MAC5 правилами и детектором.
- Собран отдельный доступный prerelease с текущим состоянием программы; перечень возможностей и ограничений приведён в `RELEASE_NOTES_v2.1.0-beta.1.md`.
- В матрице полностью подтверждены 38 из 188 требований; 150 остаются открытыми или частичными. Эта версия предназначена для использования уже реализованных возможностей и получения обратной связи, а не заявляет полный parity.

## Проверка parity — 2026-10-20

- Захватный обработчик ограничения доступа вынесен в общий UI guard; регрессии проверяют, что крестик сообщения об ошибке отрабатывает внутри закрытого инженерного представления, а соседние ограниченные действия по-прежнему блокируются.
- Проверка portable-сборки теперь подтверждает, что автономный HTML включает тот же доступный для пользователя путь закрытия баннера, обход capture-phase ограничения и сохранённую блокировку остальных инженерных действий.
- Одновременная потоковая запись XLSX в одну выбранную папку и под одним именем сериализуется локально и через Browser Locks между вкладками; повторная запись получает ошибку существующего файла, а не перезаписывает его.
- Если Browser Locks API недоступен для конкретного origin, запись использует локальную блокировку; сбой начавшейся файловой операции не запускается повторно.
- Потоковая перезапись общего portable `.madb`-архива тоже проходит под межвкладочным lock: отложенный exporter начинает читать IndexedDB после получения lock, и две вкладки не открывают writer одновременно.

## Предрелизная проверка parity — 2026-10-20

- Матрица сверена с Web-эталоном MAC Analyzer Pro 1.0.82: все 178/178 source IDs покрыты, 10 дополнительных строк описывают требования Next. Зафиксирован точный Web parity index и SHA-256; регрессии проверяют список ID и формулировки исходных пунктов.

- Каждая из 27 распознаваемых SQLite-таблиц теперь имеет явную проверку обязательных колонок; source regression сверяет требования с колонками всех восьми `CREATE TABLE` из неизменённого PyQt-файла. `mac_movements` требует `mac`, `field_name` и время в `timestamp` или legacy `changed_at`; несовместимые схемы получают диагностику, а импорт продолжает совместимые таблицы.

- SQLite `resolved_device_inventory.payload_json` больше не теряет confidence/source производителя и модели при импорте в IndexedDB Inventory. Camel/snake aliases нормализуются, confidence ограничен 0–1; unit и disposable IndexedDB regressions проверяют оба поля и оба источника.

- Импорт MAC-полей повторяет PyQt `MACValidator.normalize`: удаляет все не-HEX символы и дополняет 8/10/11-значные записи, сохраняя нормализованные all-zero/broadcast значения в данных. Строгая нормализация сильной идентичности по-прежнему отвергает эти placeholders, поэтому они не могут объединять устройства. Также поддержаны формы с пробелами между шестью байтами и тремя 4-символьными HEX-группами.

- Единая схема сравнения двух файлов включает «Время аутентификации устройства» в CSV и XLSX; добавлены регрессии на колонку и значение.

- Время аутентификации добавлено в стандартные видимые колонки Inventory и обычный XLSX Inventory; раньше поле было только в каталоге включаемых колонок и отсутствовало в экспорте по умолчанию.

- В менеджер колонок Inventory добавлено поле «Источник»: оно показывает source/provenance устройства или список его источников и может быть включено в таблицу и экспорт.

- Миграция старых настроек колонок сохраняет общий столбец `oui`, преобразуя его в OUI-3 байта по умолчанию, как в исходном Web-приложении; явные настройки OUI-4/5/6 остаются без изменений.

- XLSX-сводка аналитики сохраняет source-compatible top 50 моделей при полном подсчёте и чтении рейтинга через курсорные страницы; регрессия различает полный итог в 52 модели и 50 строк листа.

- Аудит portable-переноса классифицировал все 24 IndexedDB stores: обычные и специальные portable коллекции, отдельный экспорт именованных архивов, origin-bound file handles и перестраиваемые кэши. Disposable schema regression не позволит добавить хранилище без явной transfer-политики.

- Компактный Previous Final больше не теряет confidence и provenance производителя/модели при потоковом восстановлении: сохранены `vendorConfidence`, `vendorSource`, `modelConfidence`, `modelSource` и `fieldSources`; disposable IndexedDB regression проверяет перенос этих значений через enrichment.

- Добавлен отдельный локальный каталог IEEE CID с поиском по шестнадцатеричному Assignment и названию организации, точной пагинацией и безопасным выводом. CID явно исключён из MAC vendor lookup; данные берутся только из проверенного bundled registry.
- Исправлен потоковый импорт portable `.madb`: теперь он восстанавливает `legacyObservations` и `dataQualityReports`, которые экспортировались, но пропускались reader-ом. Экспортёр и импортёр используют общий manifest коллекций; добавлены manifest, reader и сквозные disposable IndexedDB regressions.

- Portable artifact checker теперь отклоняет сборку без recovery для ошибки, уже показанной до открытия modal dialog: проверяет встроенный `MutationObserver` и возврат баннера после закрытия диалога. Это предотвращает повторное распространение старого HTML, в котором крестик оказывался недоступен за backdrop.
- Portable `.madb` теперь сохраняет большие файлы локальной очереди расписаний из `fileHandles`: экспортирует и импортирует их порциями по 192 КиБ и атомарно связывает восстановленный Blob с записью очереди. Добавлен round-trip тест файла больше 30 МиБ.
- Portable `.madb` включает файлы очереди, содержимое которых удерживается импортированной SQLite-базой: экспорт по ID расписания находит исходную базу, читает Base64 частями и переносит вложение; без доступного reader экспорт явно завершается ошибкой. Добавлена disposable IndexedDB регрессия на перенос и отказ без reader.
- Добавлена сквозная регрессия атомарного отказа потокового архива: после staging корректного Inventory следующий некорректный History отклоняет импорт; прежние данные остаются, временные archive-записи удаляются.
- Восстановление legacy workspace больше не преобразует пробельные/hex-строки индексов колонок в индекс 0; принимает только целые числа и строки из десятичных цифр.
- После назначения роли дополнительному источнику селектор сразу обновляется, отражая сохранённую роль.
- Именованные локальные архивы захватывают бинарные вложения очереди вместе с остальными записями и выгружают только сохранённые чанки. Регрессия меняет live-запись и Blob после создания архива и проверяет сохранение первоначального состояния при экспорте/импорте.
- Восстановление именованного архива проверяет наличие Blob по сохранённой локальной ссылке; если файл был удалён, stale-ссылка больше не пропускает его восстановление.
- Совместимый object API `Database.importArchive()` также проверяет task/file association и границы чанков, восстанавливает файл вместе с записью очереди и не перезаписывает чужой локальный Blob; тесты покрывают round-trip и отказ до записи на несовпадающем task ID.
- Двойной клик в Inventory следует действиям PyQt: для MAC предлагает открыть хронологию или аналитику устройства, для модели без MAC показывает префиксы. Добавлены проверки выбора цели и привязки UI; browser smoke остаётся открытым.
- AI-анализ качества совпадает с порогом PyQt: незаполненное поле включается в проблемы только при заполненности ниже 50% для каждого из семи полей; ровно 50% не срабатывает. Регрессии покрывают boundary и 2/3 заполненность.
- Глобальный поиск принимает legacy-алиасы PyQt для производителя, форматированного MAC, IP коммутатора и порта, а также вторичный MAC из raw legacy-записи; проверены полное и сокращённое MAC-совпадения.
- Dashboard отвергает повреждённый частичный Final до показа сводки: IndexedDB интеграционная регрессия удаляет второй чанк и проверяет, что принятые первые 500 строк не попадают в UI.
- Хронология комнаты использует общий нормализатор пустых маркеров и сохраняет vendor/model confidence и source в компактном roster; carry-forward больше не оставляет placeholder вместо известного значения.
- Анализ качества использует общий `normalize.text()` для пустых маркеров; placeholder «Неизвестный вендор», «Неизвестная модель», «не заполнено» и «нет данных» больше не завышают coverage.
- Детальная аналитика и XLSX-экспорт используют тот же нормализатор пустых маркеров; кэш агрегации поднят до версии 7, чтобы ранее сохранённые подсчёты не переживали обновление правил.
- Heap preflight объединения, одиночного анализа и legacy-расписаний оценивает реальные блоки потокового SHA-256 вместо полного размера исходников; отдельные проверки расширения XLSX и полного чтения XLS сохранены.
- Одиночный анализ освобождает полный список устройств после сохранения; история повторно открывается с ограниченным preview, CSV/JSON exports читают IndexedDB чанками. Добавлены проверки поточного экспорта и восстановления preview.
- Файлы legacy-расписаний также освобождают массив одиночного анализа после записи результатов в IndexedDB; очередь сохраняет только сводные счётчики и ID снимка.
- OUI-определение теперь сохраняет confidence `0.95` и source; нормализация удерживает legacy `vendor_confidence`/`vendor_source` и model-поля в camelCase, ограничивая confidence диапазоном 0–1. Перенос пустых полей из Previous Final и запись в Inventory сохраняют confidence/source производителя и модели, включая повторное открытие IndexedDB; добавлена интеграционная регрессия.
- Текстовое определение производителя теперь читает PyQt-совместимое поле `device_name` наряду с `deviceName`; отдельная регрессия проверяет старую схему записи.
- Руководство приложения и `docs/DATA_STORAGE.md` объясняют точное расположение SQLite-базы MAC Analyzer Pro Web (`data/databases/mac_analyzer_web.db`), влияние `MAC_ANALYZER_DATA_DIR` и `MAC_ANALYZER_DATABASE_PATH`, остановку сервера перед копированием и локальный аддитивный импорт в Next; добавлена статическая регрессия документации.
- Импорт PyQt-настроек больше не перечисляет пустые `files`, `custom_columns` и `visible_columns` как потерянные значения; миграция проверена на структуре локального JSON без вывода содержимого.
- Потоковый dry-run импортёра на существующей web SQLite-базе прошёл по 19 поддерживаемым таблицам и преобразовал свыше 1,2 млн строк без пропусков; исходник открыт read-only, записи не сохранялись и не выводились.
- SQLite regression потоково обрабатывает 1 001 099 записей и закрепляет максимум 500 строк в mapper-порции; sink считает строки без их накопления.
- Release-readiness теперь группирует открытые строки по browser smoke/E2E, отсутствующему backend, внешним интеграциям и реализации, сохраняя запрет на выпуск при любой незакрытой строке.
- Проверка реестра теперь автоматически сверяет и процент полностью подтверждённого паритета, и отдельный процент строк с реализацией/автотестами, ожидающих browser smoke.
- `Ctrl+Shift+C` теперь открывает модальный менеджер колонок, как `manage_columns` в PyQt, не меняя текущую вкладку; настройки применяются к Inventory и Final, открытый Final обновляется без повторного вызова `showModal()`; добавлены фокус, синхронизация `aria-expanded` и регрессии.
- Исправлено закрытие баннера ошибки внутри ограниченного диалога: capture-phase gate пропускает кнопку закрытия и продолжает блокировать прочие инженерные действия.
- Исправлена доступность уже показанной ошибки при последующем открытии модального окна: видимый баннер автоматически перемещается в верхний слой диалога, где его можно закрыть; добавлена регрессия для последовательности открытия/закрытия.
- Менеджер результатов различает «Физический адрес» (`address`) и «Адрес из источника» (`physicalAddress`); старые стандартные подписи обновляются автоматически, уникальные пользовательские сохраняются, а повторяющиеся получают числовой суффикс.
- Руководство по legacy SQLite различает `data/legacy` в portable-поставке и относительный путь standalone PyQt, перечисляет файлы истории/vendor/statistics и порядок отдельного импорта.
- SQLite-импорт теперь переносит legacy `mac_vendor_history`, `mac_model_history` и `exports`: MAC-specific enrichment сохраняет confidence/`times_seen`/даты, журнал экспорта доступен в searchable history, а полный локальный путь выгрузки сокращается до имени файла.
- Дубли устройств между SQLite `device_inventory` и `resolved_device_inventory` связываются только при однозначном совпадении сильной идентичности; конфликтные записи сохраняются отдельно и считаются в отчёте. Восстановление архива последовательно объединяет одинаковые Inventory ID в одной странице, чтобы конкурентные IndexedDB-чтения не теряли поля. Сквозная regression проверяет объединённый результат и сильный ID-конфликт.
- Итог SQLite-импорта показывает количество связанных, неоднозначных и конфликтных Inventory-идентичностей.
- Экспорт Dashboard теперь включает пятую сохранённую диаграмму MAC churn: полный ряд MAC/появлений/исчезновений/возвращений попадает в PNG, HTML и XLSX; пятиграфиковый PNG раскладывается в три строки, а рендеринг обходится без копирования полного набора значений.
- SQLite regression автоматически считывает объявления таблиц `CREATE TABLE` из неизменённого PyQt-исходника и сверяет каждую таблицу с import/skip-политикой Next.
- Legacy `workspace.files` теперь можно восстановить в очередь объединения после явного повторного выбора исходников; восстанавливаются роль, лист Excel и ограниченные сопоставления, метаданные сводки экранируются, исходные файлы остаются локальными, а ошибка чтения корректно завершает индикатор процесса.
- Если импортированные PyQt-настройки ссылаются на отдельный файл IP→адрес, появляется действие повторно выбрать его через существующий локальный импортер; абсолютный путь не читается и не сохраняется.
- `auto_detect_address_by_ip` переносится в настраиваемое историческое IP→адрес обогащение с минимумом двух подтверждающих Final, 3 устройств и 90% согласия; доказательства и confidence остаются видимыми.
- Проверка реестра теперь сверяет прогресс активной цели с количеством полностью закрытых строк; устаревший процент или счётчик блокирует `pnpm check`.
- Статическая регрессия сверяет PyQt `comparison_fields` и `threshold` с исходным алгоритмом: эти параметры участвуют в автоматическом fuzzy-сопоставлении и `_merge_device`; переносить их в идентичность Next небезопасно, поэтому импорт настроек продолжает явно пропускать их.
- Ошибка чтения чанков активного Previous Final больше не превращается в пустую базу ни при полном объединении, ни при отдельном анализе; операция останавливается с этапом «чтение предыдущего Final», не доходя до сохранения нового снимка. Добавлена регрессия для отсутствующего указателя и повреждённого/недоступного снимка.
- `activeSnapshot()` и `activeSnapshotMetadata()` теперь пробрасывают временные ошибки IndexedDB чтения вместо маскировки их под отсутствие Final; ожидаемая ошибка целостности и stale pointer по-прежнему дают `null`. Регрессия покрывает оба accessor и неизменность active pointer.
- Автосопоставление колонок повторяет формулу legacy PyQt `AIColumnDetector`: окно до 100 строк, до 50 значений после пропуска null, затем удаление строк "nan"/"None", ключевые слова, шаблоны с семантикой Python `re.match`, веса и пороги выбора. Кнопка рекомендаций также предлагает PyQt-кандидатов выше 15%, резервируя столбцы пользовательских полей и сохраняя проверки сильной идентичности/уникальности. Регрессии покрывают строки 81–100, границу MAC >0,25, порог рекомендаций, предел 50 значений, резервирование custom-column, порядок null/placeholder и совпадение текстовых шаблонов только с начала ячейки.
- Восстановление `.madb` из папки использует только потоковый импортёр; удалён неиспользуемый путь полного чтения JSON, который отказывал на архивах больше 256 МиБ.
- Поиск identity-кандидатов в индексе FinalAnalytics собирает ключи блоками по 500 текущих устройств, обрабатывает не более 250 ключей на IndexedDB-транзакцию и добавляет найденные позиции сразу в positioned index без отдельных полной Map и массива-копии; регрессия измеряет максимум курсоров и сохраняет overflow-диагностику между блоками.
- FinalAnalytics отвергает сохранённые небезопасные счётчики устройств до построения positioned identity index; добавлена IndexedDB-регрессия на повреждённых метаданных.
- Добавлена privacy-boundary регрессия: runtime `fetch` разрешён только к локальным упакованным IEEE JSON и шрифту; XHR, WebSocket, beacon и axios transport запрещены.
- Импорт `mac_analyzer_settings.json` переносит имена и сопоставления сохранённых файлов без абсолютных путей; исходник выбирается заново, а для дополнительного файла пользователь назначает роль перед восстановлением.
- Сопоставлены `MemoryMonitor` и rule-based `AIAssistant` с браузерными heap guard и анализом качества. MAC normalizer поддерживает компактные 8/10/11 hex-форматы эталона; XLSX numeric-cell путь проверен до нормализованного устройства, добавлены граничные регрессии.
- Карточки Main/SmartRoom/DDIO принимают перетаскивание одного CSV/TSV/TXT/JSON/XLS/XLSX/XLSM через тот же локальный импорт, что и выбор в input; неподдерживаемые и множественные файлы получают понятный статус. Unit-регрессии покрывают drop, вложенный dragleave и завершение подсветки; portable wiring включён в общий тест.
- Итоговый кодовый `pnpm check`: все 1 182 теста, ESLint, проверка 188 требований, автономный HTML/worker и полный ZIP из 239 файлов прошли. Release readiness по-прежнему блокирует публикацию: 37/188 требований закрыто, 151 остаётся открытым или частичным.
- Main без MAC, serial или Device ID теперь отклоняется до SmartRoom expansion; пустой или полностью некорректный Main, как и переданный напрямую normalized-набор с записью без сильной идентичности, не превращается в новый Final. Unit и app-wiring regressions проверяют ранний отказ до сохранения.
- Полный кодовый `pnpm check`: 1 177 тестов, lint, проверка реестра, автономного HTML/worker и ZIP из 238 файлов прошли; реестр содержит 188 требований. Portable HTML размером 8 760 789 байт, SHA-256 `3B2AA39B3F9D49A730F3273A63E8FD3189B1CA9A765FBFAACBECE7865DFEA7E3`.
- Автономный HTML пересобран из актуальных исходников. Проверка release readiness показывает 19,7% (37/188 требований); 80,3%, или 151 пункт, остаются открытыми или частичными.
- Браузерные smoke/E2E проверки не выполнены в режиме только кодовых проверок. Публикация релиза пока не готова.

## 2.0.0 — 2026-10-14

- Полностью новая browser-first архитектура без старого монолитного контроллера.
- Единая идентификация по Device ID, serial, MAC и дополнительному MAC.
- Два однозначных режима `NO_EXPANSION` и `ALLOW_EXPANSION`.
- Независимая подстановка IP из DDIO по точному MAC.
- Атомарные порционные Final-снимки, Inventory и History в IndexedDB.
- Поиск по всему накопительному Inventory с сортировкой и пагинацией.
- Final-to-Final аналитика, недельная динамика и churn MAC.
- Полная карточка переговорной при разных IP коммутатора.
- Корректная работа помещений без Smartroom ID через однозначный составной ключ.
- Хронология MAC и помещения по всем Final.
- Массовая очередь Main/SmartRoom/DDIO теперь назначает пары глобально: сначала максимизирует число допустимых пар, затем минимизирует суммарное отклонение дат. Hirschberg-style DP держит линейную память по числу candidate-файлов; контрпример исправлен, а детерминированные малые графы сверены с brute-force оптимумом и добавлен dense-тест на 1 000 файлов.
- CSV/TSV/JSON/XLSX импорт и CSV/JSON/архивный экспорт.
- Встроенная IEEE OUI-база и накопительное изучение моделей.
- Автономная сборка в один HTML-файл.

## Проверка parity — 2026-10-23

- Исправлен перенос WAL SQLite: можно выбрать базу и пустой matching `<база>-wal`; режим журналирования нормализуется только на временной потоковой копии после проверки sidecar. Непустой WAL отклоняется до VFS с безопасной инструкцией, исходная база не изменяется. Добавлены regressions выбора файлов, пропуска WAL и реального Async SQLite-WASM импорта с integrity check и точным digest. Полный импорт эталонной 373-МБ базы и browser smoke не подтверждены, поэтому релиз не публикуется.

## Проверка parity — 2026-10-23

- Большой SQLite-импорт закрывает read-only WASM connection и временный VFS сразу после полного чтения исходных таблиц, до восстановления архивных страниц в IndexedDB. Regression проверяет порядок через production `Database.importArchiveEvents` и `restoreLocalArchive`; эталонная база остаётся read-only. Полный импорт эталонного файла всё ещё нужно подтвердить отдельным результатом.
- После чтения и закрытия VFS SQLite-копия удаляется до restore, только когда очередь не требует её для восстановления исходного файла. Если исходная копия нужна для queued-файла, она остаётся зарегистрированной и доступной. Регрессии покрывают раннее удаление перед production restore и сохранение источника для большого файла очереди.
