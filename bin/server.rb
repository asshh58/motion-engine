require "webrick"

port = Integer(ARGV[0] || 8787)
root = File.expand_path("..", __dir__)

MIME_TYPES = {
  ".html" => "text/html; charset=utf-8",
  ".js"   => "application/javascript; charset=utf-8",
  ".mjs"  => "application/javascript; charset=utf-8",
  ".css"  => "text/css; charset=utf-8",
  ".json" => "application/json; charset=utf-8",
  ".svg"  => "image/svg+xml",
  ".png"  => "image/png",
  ".jpg"  => "image/jpeg",
}.freeze

server = WEBrick::HTTPServer.new(
  Port: port,
  BindAddress: "127.0.0.1",
  AccessLog: [],
  Logger: WEBrick::Log.new($stderr, WEBrick::Log::WARN)
)

server.mount_proc "/" do |req, res|
  clean_path = WEBrick::HTTPUtils.unescape(req.path || "/")
  clean_path = "/studio/index.html" if clean_path == "/"
  clean_path = File.join(clean_path, "index.html") if clean_path.end_with?("/")

  target = File.expand_path(File.join(root, clean_path))
  if !target.start_with?(root) || !File.file?(target)
    res.status = 404
    res["Content-Type"] = "text/plain; charset=utf-8"
    res.body = "Not found"
    next
  end

  body = File.binread(target)
  ext = File.extname(target).downcase
  res.status = 200
  res["Content-Type"] = MIME_TYPES[ext] || "application/octet-stream"
  res["Content-Length"] = body.bytesize.to_s
  res["Cache-Control"] = "no-store"
  res.body = body
end

trap("INT") { server.shutdown }
trap("TERM") { server.shutdown }
$stdout.puts "Motion Engine Studio listening at http://127.0.0.1:#{port}/studio/"
$stdout.flush
server.start
