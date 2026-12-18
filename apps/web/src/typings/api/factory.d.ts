/**
 * Namespace Api
 *
 * All backend api type
 */
declare namespace Api {
  /**
   * namespace FactoryOrders
   *
   * backend api module: "FactoryOrders"
   */
  namespace FactoryOrders {
    /** 字典类型 */
    type FactoryOrders = Common.CommonRecord<{
      id?: string;
      orderNo: string;
      totalCount: string;
      model: string;
      warpCount: number;
      warpWeight: number;
      warpSets: number;
      singleSetTime: string;
      startupDays: number;
      multiSetTime: string;
      weftWeight: string;
      specification: string;
      batchNo: string;
      twistDirection: string;
      spindleSpeed: number;
      twist: number;
      drawRatio: number;
      feedRoller: string;
      twistI: string;
      a1: number;
      a2: number;
      a3: number;
      a4: number;
      b1: number;
      b2: number;
      b3: number;
      b4: number;
      c1: number;
      c2: number;
      c3: number;
      c4: number;
      windingI: string;
      spandexDenier: number;
      nylonDenier: number;
      nylonBatchNo: string;
      nylonTubeColor: string;
      nylonTwistDirection: string;
      spandexBatchNo: string;
      spandexTubeColor: string;
      aluminumTubeSize: string;
      downTubeCounter: string;
      finishedRollWeight: number;
      setTimer: string;
      guidePosition: string;
      finishedTubeColor: string;
      startTime: string;
      endTime: string;
      expectedEndTime: string;
      dailyOutput: string;
      monthlyOutput: string;
      standardLength: number;
      weightConversion: number;
      comprehensiveDenier: string;
      outputSpeed: string;
      remark: string;
      timeDays: number;
      timeMonths?: number;
      /** 分配员工（逗号分隔的员工 ID） */
      employeeIds?: string;
      images: any;
      image?: any[];
    }>;

    /** dict type search params */
    type FactoryOrdersSearchParams = CommonType.RecordNullable<
      Pick<Api.FactoryOrders.FactoryOrders, 'orderNo' | 'model' | 'startTime' | 'endTime'> & Api.Common.CommonSearchParams
    >;

    /** dict type operate params */
    type FactoryOrdersOperateParams = CommonType.RecordNullable<
      Pick<Api.FactoryOrders.FactoryOrders, any>
    >;

    /** dict type list */
    type FactoryOrdersList = Api.Common.PaginatingQueryRecord<FactoryOrders>;
  }
}

