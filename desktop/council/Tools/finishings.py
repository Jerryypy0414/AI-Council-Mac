"""Textile borders, trim, small architectural fittings and artwork."""
if style=='oak':
    # More depth to the city beyond the translucent shades.
    clear=mat('Daybreak','9bccee',.83,0,1.21)
    for i in range(27):
        u=-9.08+i*.319
        h=1.48+R(.28,1.74)
        o=L(u,.309,(1.05+h)*.5,.293,.051,h-1.05,mat('Horizon',C(('99c1cc','c4e0df','90accc')),.74,0,.92));o.visible_shadow=False
        for z in range(int((h-1.03)*5)):
            if R(0,1)<.25:continue
            for du in (-.06,.06):
                o=L(u+du,.276,1.164+z*.196,.073,.016,.088,glass,.0);o.visible_shadow=False
    for i in range(8):
        x=-.85-1.111*i
        L(x,-.088,1.532,.016,.032,.8,frame,.003)
    # Trim, brass glazing handles and horizontal slats cast soft broken shadows.
    for i in range(11):
        z=4.986-i*.141
        L(-5.03,-.101,z,8.52,.243,.027,bone,.005).rotation_euler.x=.27
    for u in (-8.23,-4.18,-1.85):
        L(u,-.151,4.27,.018,.02,1.59,frame,.002)
        L(u,-.177,3.54,.034,.03,.067,brass,.009)
    for u in (-7.68,-4.23,-2.53):
        L(u,-.103,2.135,.19,.076,.038,brass)
    # Bookcloth bindings, labels, live-edge shelves and cabinet chamfers.
    for i in range(8):
        u=2.255+i*.954
        for sign in (-1,1):
            B(u+sign*.389,-.733,.646,.021,.022,.824,walnut,.006)
            B(u,-.732,.65+sign*.411,.793,.02,.025,walnut,.006)
    for i in range(3):
        h=2.05+i*.966
        B(7.5,-.652,h,4.89,.02,.021,brass,.004)
        lamp(right(7.58,-.59,h+.775),right(7.52,-.22,h+.18),7,1.27,'ffd49a')
    for u,z,length in [(5.18,3.08,.44),(8.766,2.114,.645),(9.05,3.08,.5),(8.91,4.048,.61)]:
        for i in range(3):
            creeper(right(u+.083*i,-.69,z),length*R(.76,1.4),i+int(35*z),.71)
    # A hand-turned bell lamp with a fabric shade.
    for i in range(46):
        a=i*pi/23
        garden.sprig((xx+.288*cos(a),yy+.288*sin(a),zz+.462),(xx+.19*cos(a),yy+.19*sin(a),zz+.798),.005,ochre,.005)
    for d,h in ((.29,.463),(.187,.796)):ring((xx,yy,zz+h),d,.009,brass)
    # Detailed punched rim on the planter and a ribbed outer wall.
    for x,y,s in [(-4.65,1.87,1.36),(4.81,1.06,1.24)]:
        for i in range(48):
            a=i*pi/24
            garden.sprig((x+.274*s*cos(a),y+.274*s*sin(a),.083*s),(x+.328*s*cos(a),y+.328*s*sin(a),.47*s),.007*s,bone if x<0 else jade,.007*s)
    # An architectural model on the credenza.
    a,b0,c=right(5.41,-.35,1.25)
    cyl((a,b0,c+.028),.23,.056,walnut)
    for i in range(3):
        o=ring((a,b0,c+.288),.221,.009,brass)
        o.rotation_euler=(pi*.5-i*.43,.14+i*.28,i*.82)
    ball((a,b0,c+.279),(.085,)*3,teal)
    for j in range(128):
        a=j*2*pi/128
        q=(4.14*cos(a),4.14*sin(a),.048)
        garden.sprig((4.106*cos(a-.012),4.106*sin(a-.012),.049),q,.006,rug2,.007)
        garden.sprig(q,(4.106*cos(a+.012),4.106*sin(a+.012),.049),.007,rug2,.006)

elif style=='sakura':
    # Kumiko in the lower transoms of the shoji.
    for pt,values in ((left,(-3.19,-1.09)),(right,(1.01,2.82,10.48))):
        for u in values:
            for j in range(5):
                x=u-.69+.345*j
                for i in range(6):
                    a=i*pi/3
                    garden.sprig(pt(x,-.153,1.231),pt(x+.158*cos(a),-.153,1.231+.158*sin(a)),.009,rail,.009,4)
        for u in values:
            pt0=pt(u+.56,-.174,1.693)
            rod(pt0,pt(u+.56,-.174,1.875),.03,beam)
    garden_pass(True)
    # Raked gravel, a stream and stone lantern glimpsed through the opening.
    for k in range(15):
        u=-9.728+k*.377
        mossbank(left,u,-.07,.864,R(.82,1.27),C(moss))
    granite=mat('Garden stone','7a8077',.76,0,0,('a1a39a',(4,4,4)))
    x,y,z=left(-8.67,-.116,.842)
    for h,w,d in ((.07,.314,.11),(.315,.134,.45),(.563,.237,.081),(.641,.178,.08),(.997,.189,.067),(1.142,.092,.102)):
        cyl((x,y,z+h),w,d,granite,.018,n=8)
    cyl((x,y,z+1.075),.369,.137,granite,.015,.103,8)
    box((x,y,z+.822),(.245,.246,.314),glow,.021,ang)
    for j in range(4):
        t=ang+pi*.25+j*pi*.5
        cyl((x+.173*cos(t),y+.173*sin(t),z+.81),.024,.36,granite,.004,n=8)
    if vista=='winter':
        # Snow gathers along the sloping stone ledge. Model a continuous drift
        # with uneven ridges and thin melt patches over the moss.
        pts=[];faces=[]
        for k in range(145):
            u=-10.04+5.76*k/144
            for j in range(15):
                q=j/14
                along=.069*sin(4.5*u+q*3.4)+.034*cos(8.9*u)+.011*cos(27*u+q*14)
                v=-.49+.78*q
                height=.874+(.222+along+.044*cos(2.6*u))*sin(pi*q)**.42
                pts.append(left(u,v,height))
                if k and j:
                    n=k*15+j
                    faces.append((n-16,n-1,n,n-15))
        drift=meshobj('Snow drift',pts,faces)
        if drift.data.polygons[0].normal.z<0:
            drift.data.flip_normals()
        for f in drift.data.polygons:f.use_smooth=True
        finish(drift,snow)
        cyl((x,y,z+1.162),.354,.114,snow,.027,.09,8)
        ball((x,y,z+1.249),(.124,.124,.059),snow)
    garden_pass(False)
    # Brass mountings, rolled edging and the small seal on the scroll.
    for h in (.868,3.80):
        for u in (5.553,7.508):ball(right(u,-.135,h),(.057,.048,.048),brass)
    B(7.034,-.237,1.337,.115,.013,.147,tile,.006)
    for i in range(17):
        u=5.81+i*.086
        B(u,-.173,3.385,.033,.01,.093,rail,.004)
    # Stone and rush detail at the root of the bonsai.
    for i in range(61):
        a=i*2.4;r=R(.13,.5)
        garden.grain((5.38+r*cos(a),-2.62+r*sin(a),.411),(.044,.025,.02),C(moss+stones))
    for j in range(156):
        a=j*2*pi/156
        garden.sprig((4.084*cos(a-.009),4.084*sin(a-.009),.05),(4.155*cos(a+.009),4.155*sin(a+.009),.05),.005,rail,.005)
    for d in (3.364,3.441,3.607,3.69,3.853,3.931):ring((0,0,.043),d,.0039,oak)
    for i in range(3):
        B(6.639,-.875,.251+i*.046,5.8,.025,.014,beam,.006)

elif style=='riviera':
    patterned_vase(-5.66,-3.11,0,1.84,lapis,bone)
    patterned_vase(-5.052,-3.60,0,1.04,skywhite,lapis)
    for i in range(27):
        u=7.39+i*.089
        creeper(right(u,-.481-R(0,.28),4.71),R(.46,1.44)+1.08*(.55+.45*sin(i*.36)),i+100,.94,pink)
    for h in (.161,.594,.85):
        ring((4.98,1.1,h),.44+.157*h,.008,skywhite)
    for k in range(147):
        a=k*2.4;r=R(.04,.571)
        garden.grain((4.98+r*cos(a),1.1+r*sin(a),.995),(.045,.037,.025),C(stones))
    # Blue inlaid tile diamonds, scalloped valance and azure pottery bands.
    for i in range(27):
        u=.15+i*.4
        garden.fan([right(u+du,-.428,.17+dz) for du,dz in ((.059,0),(0,.073),(-.059,0),(0,-.073))],lapis)
    for i in range(21):
        u=-10.89+i*.481
        mural(left,u,-.909,4.30,.241,lapis if i%2 else skywhite)
    for u in (-9.6,-6.49,-3.38):
        for h in (.819,2.429,2.661):L(u,-.009,h,.523,.507,.035,limestone,.01)
    for u,z,s,m in [(4.25,.739,1.39,bone),(6.38,.739,1.54,bone),(5.14,2.493,1.44,bone)]:
        for h in (.111,.141,.201):
            ring(right(u,-.18,z+h*s),(.154+.206*h)*s,.007,m)
    for j in range(105):
        u=R(-11,-1.08);z=R(-3.1,-.28)
        back(horizon,u,u+R(.013,.117),.47,z,z+R(.003,.011),spark)
