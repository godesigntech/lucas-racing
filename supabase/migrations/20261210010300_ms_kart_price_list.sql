-- Howard's MS Kart price list ("Copy of Conor Price List2-1.xlsx", 10 Dec 2026): 118 products.
-- Updates names, prices, categories and photos of the 113 already in the shop, matched by the part number the
-- shop knows them by (some of the sheet's part numbers differ, so a plain CSV import would
-- have added them twice), and adds 5 new ones. Web addresses, descriptions and stock stay as they are.
-- Products that aren't on the sheet are left alone.

create temporary table price_list (external_id text primary key, is_new boolean, title text, price numeric(10,2), brand text, category text, image text) on commit drop;
insert into price_list values
  ('007Bi', false, 'MS KART PROKART', 3350.00, 'MS Kart', 'Complete kart', 'https://eshop.mskart.com/userdata/cache/images/storecards/007Bi/900/1_007Bi%20Prokart.jpg'),
  ('LR-H0144', false, 'Kart covers', 75.00, 'MS Kart', 'Accessories', 'https://eshop.mskart.com/userdata/cache/images/storecards/835A/900/835A.jpg'),
  ('LR-H0151', false, 'MS trolley', 225.00, 'MS Kart', 'Accessories', 'https://eshop.mskart.com/userdata/cache/images/storecards/836Dc/600/1_836Dc_blue.jpg'),
  ('844Cc', true, 'Tyre bag MS - NEW - blue', 34.99, 'MS Kart', 'Accessories', 'https://eshop.mskart.com/userdata/cache/images/storecards/844Cc/900/844Cc.jpg'),
  ('LR-H0143', false, 'Tyre bag MS - NEW - red', 34.99, 'MS Kart', 'Accessories', 'https://eshop.mskart.com/userdata/cache/images/storecards/844Cd/900/844Cd.jpg'),
  ('844Ca', true, 'Tyre bag MS KART - blue', 29.99, 'MS Kart', 'Accessories', 'https://eshop.mskart.com/userdata/cache/images/storecards/844Ca/900/844Ca.jpg'),
  ('844Cb', true, 'Tyre bag MS KART - red', 29.99, 'MS Kart', 'Accessories', 'https://eshop.mskart.com/userdata/cache/images/storecards/844Cb/900/844Cb.jpg'),
  ('LR-H0038', false, 'Axle clamps / collars', 10.50, null, 'Axles & stubs', 'https://thumbnails.bearingboys.co.uk/WHCADB30ST_30mm_Double_Split_Stainless_Steel_Shaft_Collar-prod-89655-1.jpg'),
  ('LR-H0043', false, 'Rear axle bearing holder D30', 62.00, null, 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/302Ac/900/302Ac.jpg'),
  ('LR-H0166', false, 'Cadet stubs', 55.00, null, 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/200B/900/200B_.jpg'),
  ('LR-H0034', false, 'Hub bearing', 8.00, null, 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/211B/900/211B.jpg'),
  ('LR-H0138', false, 'Stub axle distance ring 25,0 x 3,0 mm', 2.00, null, 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/200Fc/600/200Fc.jpg'),
  ('LR-H0021', false, 'Stub axle king pins', 8.00, null, 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/204Ha/600/204Ha.jpg'),
  ('LR-H0136', false, 'Complete EVO stub axle spacer kit in MS KART case', 62.00, null, 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/204K_box/900/204K_box.jpg'),
  ('LR-H0032', false, 'Stub bearings', 4.00, null, 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/S-211/600/S-211.jpg'),
  ('LR-H0148', false, 'Nut for stub axle', 1.00, null, 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/206A/900/206A.jpg'),
  ('LR-H0120', false, 'Weight post - PROKART', 12.00, 'MS Kart', 'Ballast', 'https://eshop.mskart.com/userdata/cache/images/storecards/817Ea/900/817Ea_.jpg'),
  ('LR-H0050', false, 'Front spoiler KG 507 Nose Cone', 65.00, 'MS Kart', 'Bodywork', 'https://eshop.mskart.com/userdata/cache/images/storecards/701Fe/900/701Fe_black.jpg'),
  ('701Ff', true, 'Front Spoiler KG 509 Nose Cone', 82.00, 'MS Kart', 'Bodywork', 'https://eshop.mskart.com/userdata/cache/images/storecards/701Ff/900/701Ff_SA509NE.jpg'),
  ('LR-H0046', false, '507 pod bars', 32.00, null, 'Bodywork', 'https://eshop.mskart.com/userdata/cache/images/storecards/107Ac/900/107Ac_507.jpg'),
  ('LR-H0057', false, 'Mounting bracket kit for front nose cone - KG', 7.50, null, 'Bodywork', 'https://eshop.mskart.com/userdata/cache/images/storecards/701Fa/900/701Fa_AT021NE.jpg'),
  ('LR-H0051', false, 'Nassau panel bracket 507/508', 15.75, null, 'Bodywork', 'https://eshop.mskart.com/userdata/cache/images/storecards/118Ci/900/118Ci.jpg'),
  ('LR-H0049', false, 'Side pod holder plastic', 7.50, null, 'Bodywork', 'https://eshop.mskart.com/userdata/cache/images/storecards/107Ax/900/107Ax.jpg'),
  ('LR-H0048', false, 'Side pod KG 507 - 1 pc', 32.00, null, 'Bodywork', 'https://eshop.mskart.com/userdata/cache/images/storecards/700Ak/900/700Ak_507.jpg'),
  ('LR-H0118', false, 'Overhaul kit for rear brake disc (bolts, screws, nuts) - EL.ZET OK, KZ', 42.00, null, 'Brakes', 'https://eshop.mskart.com/userdata/cache/images/storecards/CR3042/900/CR3042.jpg'),
  ('LR-H0105', false, 'Brake disc', 80.60, null, 'Brakes', 'https://eshop.mskart.com/userdata/cache/images/storecards/KB0836/900/KB0836.jpg'),
  ('LR-H0164', false, 'Cadet disc (El.zet mini)', 84.00, null, 'Brakes', 'https://eshop.mskart.com/userdata/cache/images/storecards/LZF405/900/LZF405.jpg'),
  ('LR-H0116', false, 'Brake caliper seal - D 31,5 mm', 4.76, null, 'Brakes', 'https://eshop.mskart.com/userdata/cache/images/storecards/519/900/519.jpg'),
  ('LR-H0117', false, 'Kelgate Brake Disc', 164.00, 'Kelgate', 'Brakes', 'https://static.wixstatic.com/media/0d029a_04ea3d884cc340a0b3fd1f0ee4f3cbb4~mv2.jpg/v1/fill/w_497,h_420,al_c,q_80,usm_0.66_1.00_0.01,enc_avif,quality_auto/0d029a_04ea3d884cc340a0b3fd1f0ee4f3cbb4~mv2.jpg'),
  ('LR-H0081', false, 'Dust seal kit', 43.90, null, 'Brakes', 'https://static.wixstatic.com/media/0d029a_2a5fe83b1859441ab0465d983ac13a8f~mv2.png/v1/fill/w_315,h_420,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/0d029a_2a5fe83b1859441ab0465d983ac13a8f~mv2.png'),
  ('LR-H0010', false, 'Kelgate side plate bearing (1pc)', 16.00, 'Kelgate', 'Brakes', 'https://static.wixstatic.com/media/0d029a_9dc745589f5a4fbf99e2646f1d41185b~mv2.png'),
  ('LR-H0011', false, 'Kelgate Brake', 680.00, 'Kelgate', 'Brakes', 'https://static.wixstatic.com/media/0d029a_9c143cd3020449af96691bb647c58add~mv2.jpg'),
  ('LR-H0013', false, 'Kelgate floater', 153.00, 'Kelgate', 'Brakes', 'https://static.wixstatic.com/media/0d029a_5a8d422377854e28945be08da1bc6c7b~mv2.jpg'),
  ('LR-H0014', false, 'Kelgate brake fluid', 33.10, 'Kelgate', 'Brakes', 'https://static.wixstatic.com/media/0d029a_29d4cc39e4c14af1be43646b54285603~mv2.jpg'),
  ('LR-H0016', false, 'Kelgate bleed screws (set of 4)', 13.50, 'Kelgate', 'Brakes', 'https://static.wixstatic.com/media/0d029a_0b746adabfd344a380dc111793ce38ec~mv2_d_6000_4000_s_4_2.jpg'),
  ('LR-H0045', false, 'Kelgate pads', 28.90, 'Kelgate', 'Brakes', 'https://static.wixstatic.com/media/0d029a_1a1d5667bc0d4b278b8764a90e0542ee~mv2.png'),
  ('LR-H0044', false, 'Rear brake pad S-220 (S-214) - hard - ENDURANCE', 28.00, 'MS Kart', 'Brakes', 'https://eshop.mskart.com/userdata/cache/images/storecards/523Gb/900/523Gb.jpg'),
  ('500Ee', false, 'Master cylinder D 23,8 mm cpl.with lever for pin D 6 mm', 115.00, 'MS Kart', 'Brakes - MS KART', 'https://eshop.mskart.com/userdata/cache/images/storecards/500Ee/900/500Ee.jpg'),
  ('LR-H0115', false, 'Front bumper holder - plastic clamp KG', 8.50, null, 'Bumpers', 'https://eshop.mskart.com/userdata/cache/images/storecards/701Cb/900/701Cb.jpg'),
  ('LR-H0112', false, 'Front bumper - lower - prolonged - Prokart, Blue Swift, Blue Phoenix', 29.21, null, 'Bumpers', 'https://eshop.mskart.com/userdata/cache/images/storecards/105Na/900/105Na.jpg'),
  ('LR-H0113', false, 'Front bumper - upper · Blue Swift, Blue Phoenix', 37.80, null, 'Bumpers', 'https://eshop.mskart.com/userdata/cache/images/storecards/105Ma/900/105Ma_1.jpg'),
  ('LR-H0114', false, 'L-shape brackets', 4.50, null, null, null),
  ('LR-H0125', false, 'Lower mounts (1 pc)', 8.50, 'MS Kart', null, 'https://eshop.mskart.com/userdata/cache/images/storecards/809B/600/809B_809Ba.jpg'),
  ('LR-H0126', false, 'Upper mounts (1 pc)', 18.00, 'MS Kart', null, 'https://eshop.mskart.com/userdata/cache/images/storecards/807A/600/807A_1.jpg'),
  ('LR-H0122', false, 'Mushroom mounts (1 pc)', 6.50, null, 'Chassis', null),
  ('LR-H0097', false, 'Skids (pair)', 20.00, null, 'Chassis', null),
  ('LR-H0158', false, 'Clutch shoes (pair)', 20.00, null, 'Clutches', null),
  ('LR-H0159', false, 'Clutch spring 1800 (2 pcs)', 3.13, null, 'Clutches', 'https://eshop.mskart.com/userdata/cache/images/storecards/1106D/900/1106D.jpg'),
  ('LR-H0062', false, '96/98 chains', 20.00, null, 'Drive & sprockets', null),
  ('LR-H0064', false, 'Chain lube', 12.00, null, 'Drive & sprockets', null),
  ('LR-H0063', false, 'Chain straps', 3.50, null, 'Drive & sprockets', null),
  ('LR-H0065', false, 'Solid sprocket', 20.00, null, 'Drive & sprockets', null),
  ('LR-H0067', false, 'Split sprocket', 25.00, null, 'Drive & sprockets', null),
  ('LR-H0070', false, 'Sprocket guard plastic, side · PRO KART - set', 27.00, 'MS Kart', 'Drive & sprockets', 'https://eshop.mskart.com/userdata/cache/images/storecards/311B/900/311B.jpg'),
  ('102Gf', false, 'Frame MS PROKART', 1350.00, 'MS Kart', 'Frame', 'https://eshop.mskart.com/userdata/cache/images/storecards/102Gf/900/102Gf_Prokart.jpg'),
  ('109Ib', false, 'Brake pedal · PRO KART', 28.60, 'MS Kart', 'Frame parts', 'https://eshop.mskart.com/userdata/cache/images/storecards/109Ma/600/109Ma.jpg'),
  ('122Ge', false, 'Floor tray AL - "H" shape · BLUE SWIFT, BLUE PHOENIX, PROKART', 72.27, 'MS Kart', 'Frame parts', 'https://eshop.mskart.com/userdata/cache/images/storecards/122Ge/900/122Ge_2024.jpg'),
  ('104A', false, 'Rear bumper - Pro Kart', 85.00, 'MS Kart', 'Frame parts', 'https://eshop.mskart.com/userdata/cache/images/storecards/104A/900/104A.jpg'),
  ('116Kf', false, 'Seat prop PROKART - rear (D32) - L - straight', 35.20, 'MS Kart', 'Frame parts', 'https://eshop.mskart.com/userdata/cache/images/storecards/116Kf/900/116Kf_Seat%20prop%20rear%20L_32mm.jpg'),
  ('116Kg', false, 'Seat prop PROKART - rear (D32) - R - straight', 35.20, 'MS Kart', 'Frame parts', 'https://eshop.mskart.com/userdata/cache/images/storecards/116Kg/900/116Kg_Seat%20prop%20rear%20R_32mm.jpg'),
  ('103Od', false, 'Torsion bar front L-315 mm · RZF29, PROKART, BLUE PHOENIX, BLUE SWIFT', 16.67, 'MS Kart', 'Frame parts', 'https://eshop.mskart.com/userdata/cache/images/storecards/103Od/900/103Od_.jpg'),
  ('202Ha', false, 'Front hub D 25 mm / L-76mm - AL · OK (with bearings)', 67.88, 'MS Kart', 'Front axle', 'https://eshop.mskart.com/userdata/cache/images/storecards/202Ha/900/202Ha.jpg'),
  ('200Ic', false, 'Stub axle left D 25 · PRO KART', 75.00, 'MS Kart', 'Front axle', 'https://eshop.mskart.com/userdata/cache/images/storecards/200Ic/900/200Ic_.jpg'),
  ('200Jc', false, 'Stub axle right D 25 · PRO KART', 75.00, 'MS Kart', 'Front axle', 'https://eshop.mskart.com/userdata/cache/images/storecards/200Jc/900/200Jc_.jpg'),
  ('LR-H0142', false, 'Fuel pipe (price per metre)', 1.50, null, 'Fuel & engine', 'https://eshop.mskart.com/userdata/cache/images/storecards/720B/900/720B.jpg'),
  ('LR-H0099', false, 'Grub screws', 0.75, null, 'Hardware', 'https://eshop.mskart.com/userdata/cache/images/storecards/204He/900/204He.jpg'),
  ('LR-H0132', false, 'K nuts', 0.75, null, 'Hardware', 'https://eshop.mskart.com/userdata/cache/images/storecards/611D/900/611D.jpg'),
  ('LR-H0098', false, 'Rear axle key way 8x7x60', 2.00, null, 'Hardware', 'https://eshop.mskart.com/userdata/cache/images/storecards/313Ga/900/313Ga.jpg'),
  ('LR-H0027', false, 'Weight Posts', 12.00, null, 'Hardware', 'https://eshop.mskart.com/userdata/cache/images/storecards/817Ea/900/817Ea_.jpg'),
  ('LR-H0149', false, 'Brake pull rod safety cable (L - 430 mm)', 8.39, null, 'Hardware', 'https://eshop.mskart.com/userdata/cache/images/storecards/540Da/900/540Da.jpg'),
  ('LR-H0162', false, 'XERAMIC bearing lube - 400 ml', 10.00, null, 'Lubricants', 'https://eshop.mskart.com/userdata/cache/images/storecards/X20416/900/X20416_0.jpg'),
  ('LR-H0005', false, 'Alloy pedals (pair)', 140.00, null, 'Pedals & controls', 'https://eshop.mskart.com/userdata/cache/images/storecards/109Jg/900/109Jg.jpg'),
  ('LR-H0092', false, 'Throttle cables holder complete - double · PRO KART', 9.44, null, 'Pedals & controls', 'https://eshop.mskart.com/userdata/cache/images/storecards/129E/900/129E.jpg'),
  ('LR-H0093', false, 'Throttle cables - complete', 15.00, 'MS Kart', 'Pedals & controls', 'https://eshop.mskart.com/userdata/cache/images/storecards/814G/900/814G.jpg'),
  ('LR-H0094', false, 'Brake pedal (steel)', 30.00, 'MS Kart', 'Pedals & controls', 'https://eshop.mskart.com/userdata/cache/images/storecards/109Ma/900/109Ma.jpg'),
  ('LR-H0095', false, 'Throttle pedal (steel)', 30.00, 'MS Kart', 'Pedals & controls', 'https://eshop.mskart.com/userdata/cache/images/storecards/109N/600/109N.jpg'),
  ('LR-H0096', false, 'Pedal restoring spring', 3.50, null, 'Pedals & controls', 'https://eshop.mskart.com/userdata/cache/images/storecards/109F/900/109F.jpg'),
  ('109Ad', true, 'Pedal stop AL', 6.00, null, 'Pedals & controls', 'https://eshop.mskart.com/userdata/cache/images/storecards/109Ad/900/109Ad.jpg'),
  ('702Ag', false, 'Nassau panel KG 506', 29.04, 'MS Kart', 'Plastic parts', 'https://eshop.mskart.com/userdata/cache/images/storecards/702Ag/900/702Ag.jpg'),
  ('702Ai', false, 'Nassau panel KG 507', 37.75, 'MS Kart', 'Plastic parts', 'https://eshop.mskart.com/userdata/cache/images/storecards/702Ai/900/702Ai_507.jpg'),
  ('702Aj', false, 'Nassau panel KG 508', 88.40, 'MS Kart', 'Plastic parts', 'https://eshop.mskart.com/userdata/cache/images/storecards/702Aj/900/702Aj.jpg'),
  ('301A', false, 'Rear axle bearing D 30 mm', 12.00, 'MS Kart', 'Rear axle', 'https://eshop.mskart.com/userdata/cache/images/storecards/301A/900/301A.jpg'),
  ('303Oa', false, 'Rear hub D30/L-74 mm - AL - double bolt - PROKART', 65.34, 'MS Kart', 'Rear axle', 'https://eshop.mskart.com/userdata/cache/images/storecards/303Oa/900/303Oa.jpg'),
  ('306E', false, 'Sprocket carrier D 30 - AL · PROKART, MINI RED SPARROW', 65.64, 'MS Kart', 'Rear axle', 'https://eshop.mskart.com/userdata/cache/images/storecards/306E/900/306E_1.jpg'),
  ('LR-H0130', false, 'Seat prop - adjustable (263 - 323 mm)', 20.00, null, 'Seats & stays', 'https://eshop.mskart.com/userdata/cache/images/storecards/116M/900/116M_.jpg'),
  ('LR-H0160', false, 'Iztech seat', 125.00, null, 'Seats & stays', null),
  ('LR-H0008', false, 'Kevlar seat', 250.00, null, 'Seats & stays', null),
  ('LR-H0072', false, 'Alloy column boss', 35.00, null, 'Steering', null),
  ('LR-H0165', false, 'Steering column MINI BLUE KITE Cadet', 28.00, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/401Cb/900/401Cb.jpg'),
  ('LR-H0163', false, 'Cadet track rods (1pc)', 9.00, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/407Y/900/407Y.jpg'),
  ('LR-H0109', false, 'Guide bushing of eccentric king pin D10mm', 5.45, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/204Gd/900/204Gd.jpg'),
  ('LR-H0129', false, 'Stub axle eccentric - 16 holes', 9.19, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/204Gg/600/204Gg.jpg'),
  ('LR-H0061', false, 'Nylon track rods (1pc)', 15.00, null, 'Steering', null),
  ('LR-H0123', false, 'Steering Wheel Wedge (Raisers)', 15.00, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/401Ib/900/401Ib_.jpg'),
  ('LR-H0088', false, 'Sniper base plate lower', 13.55, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/204Hb/900/204Hb.jpg'),
  ('LR-H0090', false, 'Stub axle eccentric SNIPER - complete', 24.99, 'MS Kart', 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/204H/900/204H.jpg'),
  ('LR-H0091', false, 'Sniper slider upper', 7.50, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/204Hc/900/204Hc.jpg'),
  ('401Ga', false, 'Steering column - BLUE PHOENIX, BLUE SWIFT, PROKART', 42.00, 'MS Kart', 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/401Ga/900/401Ga.jpg'),
  ('LR-H0074', false, 'Steering column bearing D 22 x D 8 mm', 16.95, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/404/900/404.jpg'),
  ('LR-H0156', false, 'Steering wheel raiser 10 mm', 13.71, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/401I/900/401I_.jpg'),
  ('LR-H0157', false, 'Steering wheel raiser 20 mm', 17.36, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/401Ia/900/401Ia_.jpg'),
  ('LR-H0155', false, 'Steering wheel MS KART - model KG M7 330 mm - blue/black/white', 125.00, 'MS Kart', 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/400Bk/900/400Bk.jpg'),
  ('LR-H0106', false, 'Steering wheel MS KART - model KG M6 345 mm - red/black/white', 125.00, 'MS Kart', 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/400Bi/900/400Bi.jpg'),
  ('402Db', false, 'Steering wheel boss adjustable - 5 positions - AL black', 67.00, 'MS Kart', 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/402Db/900/402Db.jpg'),
  ('LR-H0060', false, 'Track rod ends (1pc)', 10.00, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/408A/900/408A.jpg'),
  ('LR-H0059', false, 'Track rods bare (1pc)', 12.00, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/407C/900/407C.jpg'),
  ('LR-H0058', false, 'Track rods complete', 32.00, null, 'Steering', 'https://eshop.mskart.com/userdata/cache/images/storecards/407Cd/600/407Ca.jpg'),
  ('LR-H0150', false, 'Wheel nut for hub stud M8 (for wrench 13 mm)', 0.75, null, 'Wheels & rims', 'https://eshop.mskart.com/userdata/cache/images/storecards/304F/900/304F.jpg'),
  ('LR-H0127', false, 'Set of mags', 205.00, null, 'Wheels & rims', null),
  ('LZF405_kit', false, 'Rear brake disc - complete with hub - EL.ZET MINI', 148.00, 'MS Kart', 'Brakes', 'https://eshop.mskart.com/userdata/cache/images/storecards/LZF405_kit/900/LZF405_kit.jpg'),
  ('LZF405', false, 'Rear brake disc - naked - EL.ZET MINI', 84.00, 'MS Kart', 'Brakes', 'https://eshop.mskart.com/userdata/cache/images/storecards/LZF405/900/LZF405.jpg'),
  ('KU0682', false, 'Rear brake disc - complete - D 30 mm - MINI', 104.00, 'MS Kart', 'Brakes', 'https://eshop.mskart.com/userdata/cache/images/storecards/KU0682/900/KU0681.jpg'),
  ('302Dh', false, 'Rear axle bearing holder 50/80 - AL - without threaded holes', 66.55, 'MS Kart', 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/302Dh/900/302Df_302Dh_MG%20look_1%20.jpg'),
  ('302Ae', false, 'Rear axle bearing holder D 30 - AL - MINI 2025', 47.20, 'MS Kart', 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/302Ae/900/302Ae.jpg'),
  ('302Do', false, 'Rear axle bearing holder D 50/80 - AL - adjustable wheelbase', 66.00, 'MS Kart', 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/302Do/900/302Do_1.jpg'),
  ('302Dp', false, 'Rear axle bearing holder D 50/80 - MG - adjustable wheelbase', 89.50, 'MS Kart', 'Axles & stubs', 'https://eshop.mskart.com/userdata/cache/images/storecards/302Dp/900/302Dp.jpg'),
  ('611Ea', false, 'Front wheel rim with beed retainers - 5“/ 132 mm / MG LV-SERIES · DOUGLAS WHEEL', 55.30, 'MS Kart', 'Wheels & rims', 'https://eshop.mskart.com/userdata/cache/images/storecards/611Ea/900/611Ea.jpg'),
  ('CR4022', false, 'Set wheel rim MG (132/212) - full - EL.ZET.', 350.00, 'MS Kart', 'Wheels & rims', 'https://eshop.mskart.com/userdata/cache/images/storecards/CR4022/900/CR4022_1_sada.jpg');

create temporary table new_slugs (external_id text primary key, slug text) on commit drop;
insert into new_slugs values
  ('844Cc', 'tyre-bag-ms-new-blue'),
  ('844Ca', 'tyre-bag-ms-kart-blue'),
  ('844Cb', 'tyre-bag-ms-kart-red'),
  ('701Ff', 'front-spoiler-kg-509-nose-cone'),
  ('109Ad', 'pedal-stop-al');

do $$
begin
  if (select count(*) from price_list l join public.shop_products p on p.store_id = 'ms-kart' and p.external_id = l.external_id where not l.is_new) <> 113 then
    raise exception 'Some price list products are missing from the shop';
  end if;
end $$;

update public.shop_products p
set title = l.title,
    brand = coalesce(l.brand, p.brand),
    category_id = coalesce((select c.id from public.shop_categories c join public.shop_categories parent on parent.id = c.parent_id where c.store_id = 'ms-kart' and c.name = l.category limit 1), p.category_id),
    images = case when l.image is not null then array[l.image] else p.images end
from price_list l
where p.store_id = 'ms-kart' and p.external_id = l.external_id and not l.is_new;

update public.shop_variants v
set price = l.price, rrp = l.price
from price_list l
join public.shop_products p on p.store_id = 'ms-kart' and p.external_id = l.external_id
where v.product_id = p.id and not l.is_new;

insert into public.shop_products (store_id, source, external_id, slug, title, description, brand, category_id, images, is_active)
select 'ms-kart', 'ms_kart_feed', l.external_id, s.slug, l.title, '', coalesce(l.brand, ''),
  (select c.id from public.shop_categories c join public.shop_categories parent on parent.id = c.parent_id where c.store_id = 'ms-kart' and c.name = l.category limit 1),
  case when l.image is null then '{}'::text[] else array[l.image] end, true
from price_list l join new_slugs s using (external_id)
where l.is_new;

-- Same stock rules as the rest of the shop: none counted yet, available to order.
insert into public.shop_variants (product_id, sku, price, rrp, stock_quantity, track_stock, allow_backorder)
select p.id, l.external_id, l.price, l.price, 0, true, true
from price_list l
join public.shop_products p on p.store_id = 'ms-kart' and p.external_id = l.external_id
where l.is_new;
