import ExpoModulesCore
import UIKit

public final class BetweenUsCalendarModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BetweenUsCalendar")
    View(CalendarField.self) {
      Events("onDaySelected")
      Prop("day") { (view, day: String) in view.setDay(day) }
      Prop("fieldLabel") { (view, label: String) in view.button.accessibilityLabel = label }
      Prop("disabled") { (view, disabled: Bool) in view.button.isEnabled = !disabled }
      Prop("accent") { (view, accent: UIColor) in view.tintColor = accent }
      Prop("dark") { (view, dark: Bool) in view.overrideUserInterfaceStyle = dark ? .dark : .light }
    }
  }
}

final class CalendarField: ExpoView, UIPopoverPresentationControllerDelegate {
  let onDaySelected = EventDispatcher()
  let button = UIButton(configuration: .tinted())
  private var day: DateComponents?
  private weak var calendarController: DayPickerController?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    addSubview(button)
    button.translatesAutoresizingMaskIntoConstraints = false
    NSLayoutConstraint.activate([
      button.trailingAnchor.constraint(equalTo: trailingAnchor),
      button.leadingAnchor.constraint(greaterThanOrEqualTo: leadingAnchor),
      button.centerYAnchor.constraint(equalTo: centerYAnchor),
      button.heightAnchor.constraint(greaterThanOrEqualToConstant: 44)
    ])
    button.addTarget(self, action: #selector(openCalendar), for: .touchUpInside)
  }

  func setDay(_ iso: String) {
    let parts = iso.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return }
    let components = DateComponents(year: parts[0], month: parts[1], day: parts[2])
    guard let date = DayPickerController.calendar.date(from: components) else { return }
    day = components
    let title = date.formatted(date: .abbreviated, time: .omitted)
    button.configuration?.title = title
    button.accessibilityValue = title
  }

  @objc private func openCalendar() {
    guard let day, calendarController == nil,
          let presenter = appContext?.utilities?.currentViewController() else { return }
    window?.endEditing(true)
    let picker = DayPickerController(initial: day) { [weak self] selected in
      guard let year = selected.year, let month = selected.month, let day = selected.day else { return }
      self?.onDaySelected(["day": String(format: "%04d-%02d-%02d", year, month, day)])
    }
    picker.modalPresentationStyle = .popover
    picker.overrideUserInterfaceStyle = overrideUserInterfaceStyle
    picker.view.tintColor = tintColor
    guard let popover = picker.popoverPresentationController else { return }
    popover.sourceView = button
    popover.sourceRect = button.bounds
    popover.delegate = self
    popover.permittedArrowDirections = [.up, .down]
    calendarController = picker
    presenter.present(picker, animated: true)
  }

  func adaptivePresentationStyle(for controller: UIPresentationController) -> UIModalPresentationStyle { .none }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil { calendarController?.dismiss(animated: false) }
  }
}
