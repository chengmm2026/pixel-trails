# 省级边界数据

文件：china.json

来源：阿里云 DataV.GeoAtlas

下载地址：https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json

官方说明：https://datav.aliyun.com/portal/school/atlas/atlas_publish

获取日期：2026-11-19。原始 JSON 保留，包括 34 个命名省级区域和附加地理要素。页面以 SVG 简化样式展示，并附来源链接。

regions 目录包含相同来源的 33 个省级区域下一级边界文件，地址为 https://geo.datav.aliyun.com/areas_v3/bound/{adcode}_full.json 。台湾省在该数据中 childrenNum 为 0，没有伪造下一级区域。

DataV 坐标说明：https://help.aliyun.com/zh/datav/datav-7-0/user-guide/map-data-format-1 。原文件保持 GCJ-02；运行时 geo.js 用迭代近似逆转换将边界和中心点转换成 WGS-84，与 OSM 选点及用户记录统一。SVG 显示采用 Mercator，点位归属在统一后的经纬度坐标中计算。

该展示用于课程旅行记录，不作为测绘或精确边界判定依据。近似坐标转换不消除源数据本身的简化误差，边界附近的归属仍可能有误差。
