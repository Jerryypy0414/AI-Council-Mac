import Foundation
import ImageIO

/// A read-only launch check for a downloaded app. It never opens a profile,
/// dispatches a provider request, accesses Keychain or starts a local agent.
enum Installation {
    static func check() throws {
        guard let root=Bundle.main.resourceURL else { throw Failure("Missing application resources.") }
        let fm=FileManager.default
        for name in ["Site/index.html","Site/council.js","Site/council.css","deepseek.yml","Council.icns","Notices.txt","LICENSE"] {
            let url=root.appendingPathComponent(name)
            guard let size=try? url.resourceValues(forKeys:[.fileSizeKey]).fileSize, size>0
            else { throw Failure("Missing resource: "+name) }
        }
        guard fm.isExecutableFile(atPath:root.appendingPathComponent("ConnectQwen.command").path)
        else { throw Failure("The account connection script is missing or not executable.") }
        func verify(_ name:String,_ width:Int,_ height:Int) throws {
            let file=root.appendingPathComponent("Site/"+name)
            guard let src=CGImageSourceCreateWithURL(file as CFURL,nil),
                  let img=CGImageSourceCreateImageAtIndex(src,0,[kCGImageSourceShouldCacheImmediately:true] as CFDictionary)
            else { throw Failure("Missing or invalid image: "+name) }
            guard img.width==width && img.height==height else {
                throw Failure("\(name) measures \(img.width)×\(img.height). Expected \(width)×\(height).")
            }
        }
        let rooms=[("oak",828,660),("alpine",1080,900),("sakura",600,648),
                   ("nocturne",1104,564),("orbit",1344,348),("riviera",1080,828)]
        for (id,w,h) in rooms {
            try autoreleasepool {
                try verify("rooms/"+id+".jpg",3240,2520)
                try verify("vistas/"+id+".png",w,h)
            }
        }
        for season in ["spring","summer","autumn","winter"]{
            try verify("vistas/sakura-"+season+".jpg",600,648)
        }
        #if !arch(arm64)
        #error("AI Council for Mac requires an Apple silicon build.")
        #endif
        let arch="arm64"
        let version=Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "unknown"
        print("AI Council \(version) (\(arch)) · interface, six rooms and animated window assets verified.")
    }
}
