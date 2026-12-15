import UIKit

final class DayPickerController: UIViewController, UICalendarSelectionSingleDateDelegate {
  static let calendar = Calendar(identifier: .gregorian)
  private let initial: DateComponents
  private let selectDay: (DateComponents) -> Void

  init(initial: DateComponents, selectDay: @escaping (DateComponents) -> Void) {
    self.initial = initial
    self.selectDay = selectDay
    super.init(nibName: nil, bundle: nil)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { fatalError() }

  override func loadView() {
    let calendarView = UICalendarView()
    calendarView.calendar = Self.calendar
    calendarView.locale = .autoupdatingCurrent
    calendarView.backgroundColor = .systemBackground
    let selection = UICalendarSelectionSingleDate(delegate: self)
    calendarView.selectionBehavior = selection
    calendarView.setVisibleDateComponents(initial, animated: false)
    selection.setSelected(initial, animated: false)
    view = calendarView
    preferredContentSize = calendarView.systemLayoutSizeFitting(UIView.layoutFittingCompressedSize)
  }

  func dateSelection(_ selection: UICalendarSelectionSingleDate, canSelectDate date: DateComponents?) -> Bool {
    // UIKit asks for permission to deselect when the highlighted day is tapped again.
    true
  }

  func dateSelection(_ selection: UICalendarSelectionSingleDate, didSelectDate date: DateComponents?) {
    selectDay(date ?? initial)
    dismiss(animated: true)
  }
}
