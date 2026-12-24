// 썸네일 글자 읽기 (맥 기본 Vision 글자 인식 — 인터넷·키 필요 없음, 이 맥 안에서만 돈다)
// 사용: ocr 파일1.webp 파일2.webp ...  →  줄마다 {"file":..., "text": 글자, "labels": 장면 이름(영어, 확률 높은 순)}
import Foundation
import Vision
import AppKit

for path in CommandLine.arguments.dropFirst() {
  var text = ""
  var labels: [String] = []
  if let img = NSImage(contentsOfFile: path), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) {
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.recognitionLanguages = ["ko-KR", "en-US"]
    req.usesLanguageCorrection = true
    let cls = VNClassifyImageRequest()
    try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([req, cls])
    text = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: " ")
    labels = (cls.results ?? []).filter { $0.confidence > 0.3 }.prefix(8).map { $0.identifier }
  }
  let obj: [String: Any] = ["file": (path as NSString).lastPathComponent, "text": text, "labels": labels]
  if let d = try? JSONSerialization.data(withJSONObject: obj), let s = String(data: d, encoding: .utf8) { print(s) }
}
